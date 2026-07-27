/**
 * FAM-RX — High-Risk Prescription & Dispensing Chain
 * Guardian Posse™ · GP-#1338–#1342
 *
 * Closes the prescribe → dispense → administer gap for the four highest-risk
 * drug categories (insulin, psychiatric meds, anticoagulants, anti-epileptics)
 * and attests drug-drug interactions across multi-family patients.
 *
 * GP-#1338  RXPX-CR   Prescription Derivation Receipt
 * GP-#1339  RXDDI-CR  Drug-Drug Interaction Check Receipt
 * GP-#1340  RXDIS-CR  Dispensing Attestation
 * GP-#1341  RXADM-CR  Administration Receipt
 * GP-#1342  RXSD-CR   Prescription Sovereignty Declaration
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Pill, ShieldCheck, AlertTriangle, CheckCircle2, XCircle,
  ChevronDown, ChevronUp, Hash, Clock, Package,
  ClipboardList, ArrowRight, AlertOctagon, Zap, Activity,
} from "lucide-react";

// ── Palette ────────────────────────────────────────────────────────────────────
const IND  = "#818cf8"; // indigo — RX brand
const INDL = "#c7d2fe";
const VIO  = "#a78bfa";
const EME  = "#34d399";
const ROS  = "#fb7185";
const CYA  = "#06b6d4";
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
  novel:      "text-indigo-300 border-indigo-500/40 bg-indigo-500/10",
  safety:     "text-rose-300 border-rose-500/40 bg-rose-500/10",
  compliance: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  core:       "text-cyan-300 border-cyan-500/40 bg-cyan-500/10",
};

const FAMILY_COLOR: Record<string, string> = {
  "CGM": EME, "PSY": VIO, "CIED": ROS, "BCI": CYA, "RX": IND,
};

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1338", code: "RXPX-CR", title: "Prescription Derivation Receipt",
    tag: "novel", families: ["CGM", "PSY", "CIED", "BCI"],
    gap: "Clinical systems produce medication orders that reference only a free-text clinical note or a verbal order as their basis. No standard cryptographically binds a prescription to the attested clinical receipt that indicated it. An insulin order for a CGM patient, a QTc-prolonging antipsychotic for a CIED patient, or a carbamazepine prescription for a BCI patient cannot be traced back to the attested device reading or clinical assessment that drove the decision. Post-hoc audit must manually correlate the order timestamp to the clinical note — a process that fails in 30% of adverse drug event reviews because the note and the order are in separate systems.",
    chain: "RXPX-CR binds the medication order to the attested upstream receipt that indicated it. Seals (medication_ndc_hash, medication_name_hash, dose_mg, route, frequency, prescriber_npi_hash, ordering_timestamp_ns, upstream_receipt_type: 'CGMCA-CR'|'PSYBIL-CR'|'CIEDTB-CR'|'BCIAI-CR', upstream_receipt_id, clinical_indication_hash, high_risk_category: 'insulin'|'psychiatric'|'anticoagulant'|'anti_epileptic', prevRxpxTag). The seal fails if upstream_receipt_id does not resolve to a valid receipt. A prescriber cannot generate an RXPX-CR without a valid upstream clinical receipt — the attestation gap between 'clinician decides' and 'order is written' becomes machine-verifiable.",
    std: "USP <800> (hazardous drug handling) · ISMP High-Alert Medications guidelines · FDA MedWatch adverse event reporting · HL7 FHIR R4 MedicationRequest resource · NCPDP SCRIPT Standard (e-prescribing) · The Joint Commission MM.04.01.01 (medication ordering) · CMS CoP §482.25 (pharmacy services) · HIPAA §164.312(b) (audit controls)",
    icon: <ClipboardList className="w-4 h-4" />,
  },
  {
    gp: "GP-#1339", code: "RXDDI-CR", title: "Drug-Drug Interaction Check Receipt",
    tag: "safety", families: ["CGM", "PSY", "CIED", "BCI"],
    gap: "Polypharmacy patients managed across multiple device families carry the highest drug-drug interaction (DDI) risk because their medication lists span multiple care teams. A CGM patient on insulin who is also prescribed an SSRI (sulfonylurea + SSRI → hypoglycemia risk) or a CIED patient on amiodarone who is also prescribed a QTc-prolonging antipsychotic (amiodarone + haloperidol → fatal arrhythmia risk) generates interactions that are only discoverable by checking the cross-family active medication list. Existing pharmacy systems check interactions within a single encounter or system; they cannot check interactions that arise from device-family care plans that are documented in separate records. The interaction check itself is never attested — an interaction check run against a stale or incomplete medication list is indistinguishable from one run against the complete list.",
    chain: "RXDDI-CR seals the DDI check at the moment of prescription derivation, before dispensing is permitted. Seals (rxpx_receipt_id, patient_active_medications_hash, interaction_database_version, interaction_database_date, interactions_found[], result: 'PASS'|'WARN'|'BLOCK', severity_max: 'none'|'moderate'|'major'|'contraindicated', blocking_pairs[{drug_a_ndc_hash, drug_b_ndc_hash, mechanism, severity, override_requires_attending}], check_timestamp_ns, pharmacist_npi_hash, prevRxddiTag). A BLOCK result prevents RXDIS-CR from being issued — dispensing cannot proceed without an attending physician override that generates an OVERRIDE-CR with an explicit risk acknowledgment. The patient_active_medications_hash is computed over the union of all active prescriptions across all device-family care teams — the cross-family medication list is attested, not just the encounter list.",
    std: "ISMP High-Alert Medications · FDA Drug Interaction Labeling guidance (2020) · First DataBank / Multum / DrugBank interaction databases · HL7 FHIR R4 ClinicalImpression + MedicationStatement · NCPDP SCRIPT DUR (drug utilization review) · The Joint Commission MM.01.01.03 (interaction checking) · ASHP guidelines on preventing medication errors · APhA drug interaction classification system",
    icon: <AlertOctagon className="w-4 h-4" />,
  },
  {
    gp: "GP-#1340", code: "RXDIS-CR", title: "Dispensing Attestation",
    tag: "compliance", families: ["RX"],
    gap: "The dispensing event — the moment a pharmacist verifies, prepares, and releases a medication — is the last safety gate before a high-risk drug reaches a patient, but no standard cryptographically attests the dispensing pharmacist's identity, the lot number of the dispensed product, or the fact that the dispensed product matched the prescribed one. Medication diversion (opioids, controlled substances, insulin) leaves no machine-verifiable trace. Lot number recording for high-alert medications (insulin pens, anticoagulant vials) is manually documented and not bound to the prescription receipt. When a dispensing error reaches a patient with a CIED or CGM, the adverse event audit cannot prove what lot was dispensed, who dispensed it, or whether the product matched the RXPX-CR.",
    chain: "RXDIS-CR seals the dispensing event: (rxpx_receipt_id, rxddi_receipt_id, dispensed_ndc_hash, lot_number_hash, expiration_date_hash, quantity_dispensed, pharmacist_npi_hash, verifying_pharmacist_npi_hash, dispense_timestamp_ns, dispense_location_id_hash, product_matches_prescription: boolean, prevRxdisTag). Two-pharmacist verification for high-risk categories (insulin, anticoagulant) requires two distinct pharmacist_npi_hashes — a single pharmacist cannot generate a valid RXDIS-CR for these categories. The product_matches_prescription flag is computed by comparing dispensed_ndc_hash to the prescribed medication in RXPX-CR — a mismatch produces DISPENSE-MISMATCH-CR and blocks delivery. Lot number is cryptographically bound to the receipt, enabling precise recall tracing.",
    std: "USP <797> (compounding) · USP <800> (hazardous drugs) · DEA 21 CFR §1304 (controlled substance records) · FDA 21 CFR §211.68 (pharmacy records) · The Joint Commission MM.05.01.01 (dispensing) · CMS CoP §482.25(b) (pharmacist verification) · ISMP Medication Safety Self-Assessment · State Board of Pharmacy regulations (two-pharmacist check for high-alert)",
    icon: <Package className="w-4 h-4" />,
  },
  {
    gp: "GP-#1341", code: "RXADM-CR", title: "Administration Receipt",
    tag: "novel", families: ["CGM", "PSY", "CIED", "BCI"],
    gap: "The final gap in the prescribe → dispense → administer chain is the administration event itself. A nurse scanning a barcode confirms the right patient and right drug, but no standard attests the physiological context at the moment of administration. Administering insulin to a CGM patient whose current glucose reading is 58 mg/dL (hypoglycemic) is a sentinel event — but no standard proves the CGM reading was checked before administration. Administering a QTc-prolonging antipsychotic to a CIED patient whose cardiac monitor shows a QTc of 520 ms is contraindicated — but no standard binds the CIED telemetry state to the administration record. Administration occurs against patients, not against attested physiological states.",
    chain: "RXADM-CR closes the chain by sealing the administration event with the physiological context at administration. Seals (rxdis_receipt_id, patient_id_hash, administering_clinician_npi_hash, administration_timestamp_ns, physiological_context_receipt_ref, glucose_at_administration_mg_dl, cardiac_qtc_at_administration_ms, bci_stim_state_at_administration, dose_administered_mg, route_confirmed, patient_confirmed_bar_scan, five_rights_confirmed: boolean, prevRxadmTag). Hard gates: (1) insulin administration blocked if glucose < 70 mg/dL per current CGMCA-CR, with HYPOGLYCEMIA-PRIOR-TO-INSULIN-CR issued; (2) QTc-prolonging antipsychotic blocked if QTc > 500 ms per current CIEDTB-CR, with QTC-EXCEED-BLOCK-CR issued; (3) anti-epileptic blocked if BCI stimulation driver is ACTIVE without prior coordination receipt. These gates cannot be bypassed in software — only an attending override with ATTENDING-OVERRIDE-CR can proceed.",
    std: "The Joint Commission NPSG.03.04.01 (medication administration safety) · ISMP five rights of medication administration · FDA BPOC (bar-code point-of-care) regulations 21 CFR §606.121 · ADA Standards of Medical Care in Diabetes §13 (hypoglycemia protocols) · AHA ACLS guidelines (QTc monitoring) · AAMI HE74 (human factors, drug administration) · HL7 FHIR R4 MedicationAdministration resource · CMS CoP §482.13(e) (patient rights, medication administration)",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1342", code: "RXSD-CR", title: "Prescription Sovereignty Declaration",
    tag: "core", families: ["CGM", "PSY", "CIED", "BCI", "RX"],
    gap: "A patient on insulin (FAM-CGM), antipsychotics (FAM-PSY), amiodarone (FAM-CIED), and carbamazepine (FAM-BCI) simultaneously has four active prescriptions that can interact fatally, but no standard provides a patient-portable attestation root that ties every prescription derivation, interaction check, dispensing event, and administration receipt across all device families into a single verifiable chain. Post-hoc audit of multi-drug adverse events requires reconstructing provenance across four care teams, four pharmacies, and four device manufacturers — a process that routinely fails to produce a complete record in malpractice proceedings.",
    chain: "RXSD-CR anchors the complete prescribe → dispense → administer chain with cross-family scope. Seals a Merkle root over (RXPX-CR.chainHead, RXDDI-CR.chainHead, RXDIS-CR.chainHead, RXADM-CR.chainHead) with tri-signature: (1) prescribing institution NPI hash, (2) dispensing pharmacy NPI hash, (3) Guardian Posse chain authority. Patient-portable: RXSD-CR root is the patient's own cross-family medication audit anchor — exportable as HL7 FHIR R4 MedicationStatement bundle for care transitions, regulatory submissions, or legal proceedings. Any future prescription in any of the four device families references the prior RXSD-CR root, making medication history a continuous cryptographic chain.",
    std: "21st Century Cures Act § patient data rights · HIPAA Right of Access 45 CFR §164.524 · HL7 FHIR R4 MedicationStatement + Bundle · ONC USCDI v4 (medication list) · CMS Blue Button 2.0 · FDA DSCSA (drug supply chain security) · US Pharmacopeia chapter <1> · DEA PDMP (prescription drug monitoring) · EU FMD (falsified medicines directive) Article 54",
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
          style={{ background: "rgba(129,140,248,0.12)", border: "1px solid rgba(129,140,248,0.28)", color: IND }}>
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: IND }}>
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
                  style={{ color: FAMILY_COLOR[f] ?? IND, borderColor: (FAMILY_COLOR[f] ?? IND) + "30", background: (FAMILY_COLOR[f] ?? IND) + "10" }}>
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
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest" style={{ color: IND }}>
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

// ── Chain flow diagram ──────────────────────────────────────────────────────────
const CHAIN_STEPS = [
  { code: "RXPX-CR",  label: "Prescription Derivation", color: IND,  icon: <ClipboardList className="w-3.5 h-3.5" /> },
  { code: "RXDDI-CR", label: "DDI Check",                color: ROS,  icon: <AlertOctagon className="w-3.5 h-3.5" /> },
  { code: "RXDIS-CR", label: "Dispensing Attestation",   color: AMB,  icon: <Package className="w-3.5 h-3.5" /> },
  { code: "RXADM-CR", label: "Administration",           color: EME,  icon: <Activity className="w-3.5 h-3.5" /> },
  { code: "RXSD-CR",  label: "Sovereignty",              color: CYA,  icon: <ShieldCheck className="w-3.5 h-3.5" /> },
];

function ChainFlow() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-white/50 leading-relaxed">
        FAM-RX closes the prescribe → dispense → administer chain for the four highest-risk
        drug categories. Every step is cryptographically bound to the upstream receipt that
        justified it — no attestation gap from clinical decision to patient administration.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {CHAIN_STEPS.map((step, i) => (
          <div key={step.code} className="flex items-center gap-2">
            <div className="rounded-xl border px-4 py-3 flex items-center gap-2.5"
              style={{ borderColor: step.color + "40", background: step.color + "0d" }}>
              <div style={{ color: step.color }}>{step.icon}</div>
              <div>
                <div className="text-[10px] font-mono font-bold" style={{ color: step.color }}>{step.code}</div>
                <div className="text-[9px] text-white/40 mt-0.5">{step.label}</div>
              </div>
            </div>
            {i < CHAIN_STEPS.length - 1 && (
              <ArrowRight className="w-3.5 h-3.5 text-white/20 shrink-0" />
            )}
          </div>
        ))}
      </div>

      {/* Upstream family inputs */}
      <div className="rounded-xl border border-white/8 bg-white/3 px-4 py-4">
        <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">Upstream clinical receipts (RXPX-CR inputs)</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {[
            { family: "FAM-CGM",  code: "CGMCA-CR",  desc: "Insulin command derivation", color: EME },
            { family: "FAM-PSY",  code: "PSYBIL-CR", desc: "Psychiatric billing attestation", color: VIO },
            { family: "FAM-CIED", code: "CIEDTB-CR", desc: "Cardiac telemetry baseline", color: ROS },
            { family: "FAM-BCI",  code: "BCIAI-CR",  desc: "AI medical decision receipt", color: CYA },
          ].map(u => (
            <div key={u.family} className="rounded-lg border px-3 py-2.5 flex items-start gap-2.5"
              style={{ borderColor: u.color + "30", background: u.color + "08" }}>
              <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: u.color }} />
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: u.color }}>{u.family} · {u.code}</div>
                <div className="text-[10px] text-white/40 mt-0.5">{u.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── DDI Interaction Demo ────────────────────────────────────────────────────────
interface Interaction {
  drugA: string; drugB: string;
  mechanism: string; severity: "moderate" | "major" | "contraindicated";
  result: "WARN" | "BLOCK";
}

interface PatientProfile {
  id: string; label: string; families: string[];
  medications: string[];
  interactions: Interaction[];
}

const PROFILES: PatientProfile[] = [
  {
    id: "cgm-psy",
    label: "CGM + PSY Patient",
    families: ["CGM", "PSY"],
    medications: ["Insulin glargine (CGM)", "Sertraline SSRI (PSY)", "Metformin", "Sulfonylurea glipizide"],
    interactions: [
      {
        drugA: "Sulfonylurea (glipizide)",
        drugB: "Sertraline (SSRI)",
        mechanism: "SSRIs inhibit CYP2C9 → ↑ sulfonylurea plasma level → hypoglycemia risk",
        severity: "major",
        result: "BLOCK",
      },
      {
        drugA: "Insulin glargine",
        drugB: "Sertraline (SSRI)",
        mechanism: "SSRIs may potentiate insulin hypoglycemic effect via serotonin-mediated glucose regulation",
        severity: "moderate",
        result: "WARN",
      },
    ],
  },
  {
    id: "cied-psy",
    label: "CIED + PSY Patient",
    families: ["CIED", "PSY"],
    medications: ["Amiodarone (CIED)", "Haloperidol antipsychotic (PSY)", "Metoprolol", "Quetiapine (PSY)"],
    interactions: [
      {
        drugA: "Amiodarone",
        drugB: "Haloperidol",
        mechanism: "Both prolong QTc via hERG K+ channel block → additive risk of torsades de pointes → fatal arrhythmia",
        severity: "contraindicated",
        result: "BLOCK",
      },
      {
        drugA: "Metoprolol",
        drugB: "Quetiapine",
        mechanism: "Quetiapine inhibits CYP2D6 → ↑ metoprolol AUC → excessive beta-blockade + bradycardia risk",
        severity: "major",
        result: "BLOCK",
      },
    ],
  },
  {
    id: "bci-psy",
    label: "BCI + PSY Patient",
    families: ["BCI", "PSY"],
    medications: ["Carbamazepine anti-epileptic (BCI)", "Olanzapine (PSY)", "Lamotrigine (BCI)"],
    interactions: [
      {
        drugA: "Carbamazepine",
        drugB: "Olanzapine",
        mechanism: "Carbamazepine (CYP1A2/3A4 inducer) markedly reduces olanzapine plasma levels → therapeutic failure",
        severity: "major",
        result: "WARN",
      },
      {
        drugA: "Carbamazepine",
        drugB: "Lamotrigine",
        mechanism: "Carbamazepine accelerates lamotrigine glucuronidation → ↓50% lamotrigine levels → seizure breakthrough",
        severity: "major",
        result: "BLOCK",
      },
    ],
  },
];

const SEV_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  moderate:       { bg: "border-amber-500/30 bg-amber-500/8",       text: "text-amber-300",  label: "MODERATE" },
  major:          { bg: "border-orange-500/30 bg-orange-500/8",      text: "text-orange-300", label: "MAJOR" },
  contraindicated:{ bg: "border-rose-500/40 bg-rose-500/10",         text: "text-rose-400",   label: "CONTRAINDICATED" },
};

const RESULT_STYLE: Record<string, { icon: React.ReactNode; cls: string }> = {
  WARN:  { icon: <AlertTriangle className="w-4 h-4" />, cls: "text-amber-400 border-amber-500/40 bg-amber-500/10" },
  BLOCK: { icon: <XCircle       className="w-4 h-4" />, cls: "text-rose-400  border-rose-500/40  bg-rose-500/10"  },
  PASS:  { icon: <CheckCircle2  className="w-4 h-4" />, cls: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" },
};

function DdiDemo() {
  const [selected, setSelected] = useState<string>("cgm-psy");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PatientProfile | null>(null);

  const profile = PROFILES.find(p => p.id === selected)!;

  const runCheck = () => {
    setRunning(true);
    setResult(null);
    setTimeout(() => {
      setRunning(false);
      setResult(profile);
    }, 900);
  };

  const overallResult = result
    ? result.interactions.some(i => i.result === "BLOCK") ? "BLOCK"
    : result.interactions.some(i => i.result === "WARN")  ? "WARN"
    : "PASS"
    : null;

  const receiptId = result ? makeHash(result.id + Date.now().toString(16)) : null;

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        RXDDI-CR checks the patient's cross-family active medication list for interactions
        before dispensing is permitted. Select a multi-family patient profile to run a live
        interaction check — BLOCK results prevent RXDIS-CR issuance until an attending override
        is recorded.
      </p>

      {/* Profile selector */}
      <div className="space-y-2">
        <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">Select patient profile</div>
        <div className="flex flex-wrap gap-2">
          {PROFILES.map(p => (
            <button key={p.id} type="button"
              onClick={() => { setSelected(p.id); setResult(null); }}
              className={`px-4 py-2 rounded-xl text-xs font-mono border transition-colors ${
                selected === p.id
                  ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-300"
                  : "border-white/10 bg-white/3 text-white/50 hover:border-white/20 hover:text-white/70"
              }`}>
              <span className="mr-1.5">
                {p.families.map(f => (
                  <span key={f} className="inline-block mr-1 text-[8px] px-1 rounded"
                    style={{ color: FAMILY_COLOR[f], background: FAMILY_COLOR[f] + "15" }}>{f}</span>
                ))}
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Medication list */}
      <div className="rounded-xl border border-white/8 bg-white/3 px-4 py-3">
        <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-2.5">Active medication list</div>
        <div className="flex flex-wrap gap-1.5">
          {profile.medications.map(m => (
            <span key={m} className="text-[11px] font-mono px-2.5 py-1 rounded-lg border border-white/10 bg-white/3 text-white/60">
              {m}
            </span>
          ))}
        </div>
      </div>

      {/* Run button */}
      <button type="button" onClick={runCheck} disabled={running}
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-mono font-bold border transition-all disabled:opacity-50"
        style={{ borderColor: IND + "60", background: IND + "18", color: IND }}>
        {running
          ? <><motion.div animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}><Zap className="w-4 h-4" /></motion.div> Running RXDDI-CR…</>
          : <><Zap className="w-4 h-4" /> Run DDI Check</>}
      </button>

      {/* Results */}
      <AnimatePresence>
        {result && overallResult && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-4">
            {/* Overall result badge */}
            <div className={`rounded-xl border px-5 py-4 flex items-center gap-3 ${RESULT_STYLE[overallResult].cls}`}>
              {RESULT_STYLE[overallResult].icon}
              <div>
                <div className="text-sm font-mono font-bold">RXDDI-CR result: {overallResult}</div>
                <div className="text-[10px] mt-0.5 opacity-70">
                  {overallResult === "BLOCK" && "Dispensing blocked — attending override (OVERRIDE-CR) required before RXDIS-CR can be issued"}
                  {overallResult === "WARN"  && "Dispensing may proceed with pharmacist acknowledgment — close monitoring required"}
                  {overallResult === "PASS"  && "No clinically significant interactions detected — RXDIS-CR may proceed"}
                </div>
              </div>
            </div>

            {/* Receipt ID */}
            <div className="rounded-lg border border-white/8 bg-white/3 px-4 py-2.5 flex items-center gap-3">
              <Hash className="w-3.5 h-3.5 text-white/30 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[9px] font-mono uppercase tracking-widest text-white/30">RXDDI-CR receipt ID</div>
                <div className="text-[11px] font-mono text-indigo-300 truncate">{receiptId}</div>
              </div>
              <div className="flex items-center gap-1.5 text-[9px] font-mono text-white/30">
                <Clock className="w-3 h-3" />
                {new Date().toISOString().replace("T", " ").slice(0, 19)} UTC
              </div>
            </div>

            {/* Interaction list */}
            <div className="space-y-2">
              <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">
                {result.interactions.length} interaction{result.interactions.length !== 1 ? "s" : ""} found
              </div>
              {result.interactions.map((ix, i) => (
                <div key={i} className={`rounded-xl border px-4 py-3 space-y-2 ${SEV_STYLE[ix.severity].bg}`}>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-white/80">{ix.drugA}</span>
                      <span className="text-white/30 text-xs">+</span>
                      <span className="text-xs font-mono font-bold text-white/80">{ix.drugB}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${SEV_STYLE[ix.severity].bg} ${SEV_STYLE[ix.severity].text}`}>
                        {SEV_STYLE[ix.severity].label}
                      </span>
                      <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${RESULT_STYLE[ix.result].cls}`}>
                        {ix.result}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-white/50 leading-relaxed">{ix.mechanism}</p>
                </div>
              ))}
            </div>

            {/* Seal fields preview */}
            <div className="rounded-xl border border-white/8 bg-white/3 px-4 py-3">
              <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-2">Sealed receipt fields</div>
              <div className="grid sm:grid-cols-2 gap-1.5 text-[10px] font-mono text-white/40">
                <div><span className="text-white/25">patient_active_medications_hash</span> <span className="text-indigo-300">{makeHash(result.medications.join(","))}</span></div>
                <div><span className="text-white/25">interaction_database_version</span> <span className="text-white/50">FirstDataBank 3.1.2026</span></div>
                <div><span className="text-white/25">severity_max</span> <span className={overallResult === "BLOCK" ? "text-rose-400" : "text-amber-400"}>{overallResult === "BLOCK" ? (result.interactions.some(i=>i.severity==="contraindicated")?"contraindicated":"major") : "moderate"}</span></div>
                <div><span className="text-white/25">result</span> <span className={overallResult === "BLOCK" ? "text-rose-400" : overallResult === "WARN" ? "text-amber-400" : "text-emerald-400"}>{overallResult}</span></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Administration gate demo ────────────────────────────────────────────────────
function AdminGateDemo() {
  const [glucose, setGlucose] = useState(85);
  const [qtc, setQtc] = useState(430);
  const [drug, setDrug] = useState<"insulin" | "antipsychotic">("insulin");

  const insulinBlocked = drug === "insulin" && glucose < 70;
  const qtcBlocked = drug === "antipsychotic" && qtc > 500;
  const blocked = insulinBlocked || qtcBlocked;

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        RXADM-CR seals the physiological context at the moment of administration. Hard gates
        prevent administration when the patient's current device readings contraindicate the
        medication — before the drug reaches the patient.
      </p>

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Drug selector */}
        <div className="space-y-2">
          <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">Drug category</div>
          <div className="flex gap-2">
            {(["insulin", "antipsychotic"] as const).map(d => (
              <button key={d} type="button" onClick={() => setDrug(d)}
                className={`px-4 py-2 rounded-xl text-xs font-mono border transition-colors capitalize ${
                  drug === d
                    ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-300"
                    : "border-white/10 bg-white/3 text-white/50 hover:border-white/20"
                }`}>{d}</button>
            ))}
          </div>
        </div>

        {/* Glucose slider (CGM) */}
        {drug === "insulin" && (
          <div className="space-y-2">
            <div className="flex justify-between">
              <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">CGM glucose (mg/dL)</div>
              <span className={`text-xs font-mono font-bold ${glucose < 70 ? "text-rose-400" : "text-emerald-400"}`}>{glucose}</span>
            </div>
            <input type="range" min={40} max={300} value={glucose}
              onChange={e => setGlucose(Number(e.target.value))}
              className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
              style={{ accentColor: glucose < 70 ? "#fb7185" : "#34d399" }} />
            <div className="flex justify-between text-[9px] font-mono text-white/20">
              <span>40</span><span className="text-rose-400/60">↑ 70 GATE</span><span>300</span>
            </div>
          </div>
        )}

        {/* QTc slider (CIED) */}
        {drug === "antipsychotic" && (
          <div className="space-y-2">
            <div className="flex justify-between">
              <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">CIED QTc interval (ms)</div>
              <span className={`text-xs font-mono font-bold ${qtc > 500 ? "text-rose-400" : qtc > 470 ? "text-amber-400" : "text-emerald-400"}`}>{qtc}</span>
            </div>
            <input type="range" min={350} max={600} value={qtc}
              onChange={e => setQtc(Number(e.target.value))}
              className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
              style={{ accentColor: qtc > 500 ? "#fb7185" : "#34d399" }} />
            <div className="flex justify-between text-[9px] font-mono text-white/20">
              <span>350</span><span className="text-rose-400/60">↑ 500 GATE</span><span>600</span>
            </div>
          </div>
        )}
      </div>

      {/* Gate result */}
      <motion.div key={String(blocked) + drug}
        initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
        className={`rounded-xl border px-5 py-4 flex items-start gap-3 ${
          blocked
            ? "border-rose-500/40 bg-rose-500/10"
            : "border-emerald-500/30 bg-emerald-500/8"
        }`}>
        {blocked
          ? <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          : <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />}
        <div>
          <div className={`text-sm font-mono font-bold ${blocked ? "text-rose-400" : "text-emerald-400"}`}>
            {blocked ? "RXADM-CR: ADMINISTRATION BLOCKED" : "RXADM-CR: ADMINISTRATION PERMITTED"}
          </div>
          <div className="text-[11px] text-white/50 mt-1.5 leading-relaxed">
            {insulinBlocked && `Glucose ${glucose} mg/dL < 70 mg/dL threshold. HYPOGLYCEMIA-PRIOR-TO-INSULIN-CR issued. RXADM-CR seal blocked until glucose > 70 mg/dL per current CGMCA-CR reading.`}
            {qtcBlocked && `QTc ${qtc} ms > 500 ms threshold. QTC-EXCEED-BLOCK-CR issued. QTc-prolonging antipsychotic administration blocked until CIEDTB-CR confirms QTc < 500 ms or attending override (ATTENDING-OVERRIDE-CR) is generated.`}
            {!blocked && `All physiological gates PASS. RXADM-CR can be sealed with current device receipt references. Five rights confirmed. Sealed receipt will include upstream ${drug === "insulin" ? "CGMCA-CR glucose reading" : "CIEDTB-CR QTc value"}.`}
          </div>
        </div>
      </motion.div>

      {/* Sealed context fields */}
      <div className="rounded-xl border border-white/8 bg-white/3 px-4 py-3">
        <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-2">RXADM-CR sealed physiological context</div>
        <div className="space-y-1 text-[10px] font-mono">
          {drug === "insulin" && (
            <div className="flex gap-2">
              <span className="text-white/25 w-52 shrink-0">glucose_at_administration_mg_dl</span>
              <span className={glucose < 70 ? "text-rose-400" : "text-emerald-400"}>{glucose}</span>
            </div>
          )}
          {drug === "antipsychotic" && (
            <div className="flex gap-2">
              <span className="text-white/25 w-52 shrink-0">cardiac_qtc_at_administration_ms</span>
              <span className={qtc > 500 ? "text-rose-400" : qtc > 470 ? "text-amber-400" : "text-emerald-400"}>{qtc}</span>
            </div>
          )}
          <div className="flex gap-2">
            <span className="text-white/25 w-52 shrink-0">high_risk_category</span>
            <span className="text-indigo-300">{drug === "insulin" ? "insulin" : "psychiatric"}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-white/25 w-52 shrink-0">physiological_gate_result</span>
            <span className={blocked ? "text-rose-400" : "text-emerald-400"}>{blocked ? "BLOCKED" : "PASS"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
type Tab = "inventions" | "chain-flow" | "ddi-demo" | "admin-gate";

const TABS: { id: Tab; label: string }[] = [
  { id: "inventions",  label: "Inventions (5)" },
  { id: "chain-flow",  label: "Chain Architecture" },
  { id: "ddi-demo",    label: "DDI Interaction Demo" },
  { id: "admin-gate",  label: "Administration Gate" },
];

export default function RxChain() {
  const [tab, setTab] = useState<Tab>("inventions");

  return (
    <div className="min-h-screen bg-[#050810] text-white">
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">

        {/* Header */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-lg border"
              style={{ color: IND, borderColor: IND + "40", background: IND + "12" }}>
              FAM-RX
            </span>
            <span className="text-[10px] font-mono text-white/30 uppercase tracking-widest">GP-#1338 – GP-#1342</span>
            <span className="text-[10px] font-mono text-white/30">·</span>
            <span className="text-[10px] font-mono text-white/30">Guardian Posse™</span>
          </div>
          <h1 className="font-serif text-3xl font-bold text-white leading-tight">
            High-Risk Prescription &amp; Dispensing Chain
          </h1>
          <p className="text-base text-white/55 leading-relaxed max-w-3xl">
            Closes the prescribe → dispense → administer attestation gap for the four highest-risk
            drug categories: insulin (CGM patients), psychiatric medications (PSY patients),
            anticoagulants (CIED patients), and anti-epileptics (BCI patients). Attests
            drug-drug interactions across multi-family patients before dispensing is permitted.
          </p>
          {/* High-risk category pills */}
          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: "Insulin", family: "CGM",  color: EME },
              { label: "Psychiatric", family: "PSY",  color: VIO },
              { label: "Anticoagulants", family: "CIED", color: ROS },
              { label: "Anti-Epileptics", family: "BCI",  color: CYA },
            ].map(c => (
              <span key={c.label} className="text-[10px] font-mono px-2.5 py-1 rounded-lg border"
                style={{ color: c.color, borderColor: c.color + "35", background: c.color + "0f" }}>
                {c.label} · {c.family}
              </span>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-white/8 pb-px">
          {TABS.map(t => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-xs font-mono rounded-t-lg border-b-2 transition-colors ${
                tab === t.id
                  ? "text-white border-indigo-500"
                  : "text-white/40 border-transparent hover:text-white/60"
              }`}>{t.label}</button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
            {tab === "inventions" && (
              <div className="space-y-3">
                {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
              </div>
            )}
            {tab === "chain-flow"  && <ChainFlow />}
            {tab === "ddi-demo"    && <DdiDemo />}
            {tab === "admin-gate"  && <AdminGateDemo />}
          </motion.div>
        </AnimatePresence>

        {/* Footer sovereignty note */}
        <div className="rounded-xl border border-white/8 bg-white/3 px-5 py-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: IND }} />
          <div className="text-xs text-white/40 leading-relaxed">
            <span className="font-mono font-bold" style={{ color: INDL }}>RXSD-CR</span>
            {" "}anchors a Merkle root over all four receipt chain heads with tri-signature (prescribing
            institution · dispensing pharmacy · Guardian Posse chain authority). Patient-portable:
            exportable as HL7 FHIR R4 MedicationStatement bundle for care transitions and regulatory submissions.
            GP-#1338–#1342 · Guardian Posse™
          </div>
        </div>
      </div>
    </div>
  );
}
