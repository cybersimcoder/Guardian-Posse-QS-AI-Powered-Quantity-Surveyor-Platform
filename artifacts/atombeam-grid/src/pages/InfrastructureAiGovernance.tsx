/**
 * /infrastructure-ai-governance
 * Infrastructure AI Governance Receipt (IAGR) — GP-#315 · PCM-CCII
 *
 * The Power Grid Chain seals PMU samples. The Pipeline Chain seals
 * acoustic emissions. The Bridge Chain seals strain events. The Seismic
 * Chain seals P-wave onset. None govern the AI models that analyze that
 * data — the anomaly detectors, classifiers, and predictors. IAGR closes
 * that gap across four regulatory domains simultaneously.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Zap, Layers, AlertTriangle, Globe } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The four domains and their AI governance gaps ─────────────────────────── */
const DOMAINS = [
  {
    domain: "Power Grid — NERC CIP + AI Load Forecasting / Fault Isolation",
    chain: "/power-grid-chain",
    chainLabel: "Power Grid Chain",
    regulatory: "NERC CIP-012 (communications security), NERC CIP-013 (supply chain), NERC CIP-007 (systems security management). NIST AI RMF applies as a cross-cutting framework for AI systems in critical infrastructure.",
    aiUse: "AI-assisted frequency regulation (real-time load/generation balancing), fault isolation (which breaker to trip to contain a cascade), load forecasting (next 4-hour demand prediction for dispatch). The 2003 Northeast blackout cascade was initiated by a software failure to alarm — an AI anomaly detector on the same system could have flagged the developing conditions 8 minutes earlier.",
    gap: "The Power Grid Chain seals PMU (Phasor Measurement Unit) samples and relay trip commands — it proves the sensor data was not tampered with and the commands were issued. It does not govern the AI model that analyzed the PMU data and recommended the trip command. Who authorized that AI model for this grid region? What is its confidence envelope? What happens when the AI anomaly detector produces a FALSE_POSITIVE at 02:00 and trips a circuit breaker unnecessarily?",
    iagr: "IAGR for power grid operations: the NERC-registered transmission operator's credential authorizes the AI model for their grid region (the infrastructure equivalent of AMAR). Each AI-assisted relay trip recommendation generates an AIGR receipt: model_id, PMU input hash, recommendation confidence, NERC CIP regulatory reference. The IAGR carries the authorized operating envelope (frequency bounds, voltage bounds within which AI is authorized to recommend trips — outside this envelope, the AI recommendation requires human confirmation).",
  },
  {
    domain: "Pipeline — PHMSA 49 CFR + AI Leak Detection / Pressure Anomaly",
    chain: "/pipeline-leak-chain",
    chainLabel: "Pipeline Leak Chain",
    regulatory: "PHMSA 49 CFR Part 192 (gas transmission), Part 195 (hazardous liquids). NIST AI RMF. TSA Pipeline Security Directives (2021-02 series for cybersecurity).",
    aiUse: "AI-assisted leak detection: acoustic emission classifiers distinguish pipe-wall stress events from weld defects from environmental noise. Pressure transient analysis: AI classifiers distinguish leak-induced pressure drops from valve operations from operational pressure cycling. Cathodic protection assessment: AI monitors anode depletion rates and corrosion risk across hundreds of pipeline segments simultaneously.",
    gap: "The Pipeline Leak Chain seals acoustic emissions, pressure differentials, and cathodic protection survey records — it proves the sensor readings were authentic and untampered. It does not govern the AI classifier that analyzed those readings. A FALSE_NEGATIVE from the AI leak detector — classifying a real leak signal as noise — is a governance failure that the Pipeline Leak Chain cannot detect. The chain proves the data was sealed; it cannot prove the AI that analyzed it was authorized, calibrated, and operating within its validated envelope.",
    iagr: "IAGR for pipeline operations: the PHMSA-regulated operator's credential authorizes the AI classifier for their pipeline segment. The AI's validated detection envelope (acoustic frequency range, pressure differential threshold, cathodic current range) is declared in the authorization — analogous to the AMAR's authorized_target_classes[] for military AI. Inferences outside the validated envelope generate an IAGR ENVELOPE_EXCEEDED flag. A False Negative is not directly detectable by the IAGR, but a leak signal that the AI classified at LOW_CONFIDENCE (below the threshold requiring human review) is flagged — creating a reviewable record of every low-confidence inference that was not escalated.",
  },
  {
    domain: "Bridge Structural Health — FHWA / NBI + AI Remaining Useful Life",
    chain: "/bridge-chain",
    chainLabel: "Bridge Health Chain",
    regulatory: "FHWA Bridge Inspection Standards (23 CFR Part 650), National Bridge Inspection Standards (NBIS), AASHTO Manual for Bridge Evaluation. NIST AI RMF.",
    aiUse: "AI structural health monitoring: strain gauge trend analysis (detecting load redistribution patterns before visible cracking), crack growth rate prediction (AI fits Paris Law curves to acoustic emission data), remaining useful life (RUL) estimation (when does this bridge segment need intervention?). The I-35W bridge collapse (2008) involved gusset plates that were understressed by the original design — an AI anomaly detector on the vibration signature of that bridge might have flagged the stiffness change months earlier.",
    gap: "The Bridge Health Chain closes the 'self-reported rating' gap in the National Bridge Inspection (NBI) — sealing strain, crack growth, and load events at the sensor level. It proves the data was authentic. It does not govern the AI model that estimated the remaining useful life from that data. What confidence interval does the RUL model provide? Was it validated on bridge types similar to this structure? Who authorized this AI model for this bridge's structural class?",
    iagr: "IAGR for structural health monitoring: the licensed structural engineer's credential (PE stamp equivalent in digital form) authorizes the AI RUL model for this bridge's structural classification (steel truss / concrete deck / cable-stayed). The AI's validated structural class scope is the infrastructure authorization envelope. An RUL estimate below the intervention threshold generates an IAGR receipt that is automatically forwarded to the FHWA reporting system — creating a tamper-evident record that an AI system flagged a below-threshold condition, distinct from the sensor data chain.",
  },
  {
    domain: "Seismic Early Warning — USGS ShakeAlert + AI P-wave Classification",
    chain: "/seismic-chain",
    chainLabel: "Seismic Chain",
    regulatory: "USGS ShakeAlert operational standards, NEHRP (National Earthquake Hazard Reduction Program), state-level early warning authority (California OES, Oregon OEM, Washington EMD). NIST AI RMF.",
    aiUse: "AI P-wave classification: distinguishing earthquake P-waves from industrial vibration, vehicle traffic, and local blasting events. Magnitude estimation: AI fits attenuation models to the first 3 seconds of P-wave data to estimate magnitude before S-wave arrival. Actuator triggering: AI-authorized commands that activate gas shutoffs, railroad crossing gates, and elevator braking systems based on ShakeAlert magnitude estimates.",
    gap: "The Seismic Chain closes the USGS ShakeAlert 'last-mile accountability' gap — sealing P-wave onset, magnitude estimates, and actuator commands for insurance and liability. It proves the chain of custody from sensor to actuator. It does not govern the AI classifier that made the P-wave / false-alarm determination. A FALSE_POSITIVE from the AI classifier that triggers gas shutoffs across a city is a governance event — who authorized this AI model, what was its false-positive rate in its validation dataset, and was it validated on the local geology type of this seismic zone?",
    iagr: "IAGR for seismic early warning: the USGS-authorized network operator's credential authorizes the AI P-wave classifier for their seismic zone. The classifier's validated false-positive rate and the local geology validation scope are declared in the authorization. Each actuator trigger command carries an IAGR receipt — if the trigger was based on an AI classification with LOW_CONFIDENCE or on a P-wave signature outside the classifier's validated geology type, the IAGR flags it. Post-event, the review chain can determine: was the trigger from a HIGH_CONFIDENCE AI classification within validated scope, or a LOW_CONFIDENCE classification that was escalated anyway?",
  },
];

/* ─── Multi-regulatory IAGR ─────────────────────────────────────────────────── */
const MULTI_REG_CASES = [
  {
    scenario: "A natural gas pipeline serves power plants — PHMSA + NERC CIP overlap",
    problem: "An AI anomaly detection event on a natural gas pipeline also triggers NERC CIP obligations if the pipeline serves power generation facilities. PHMSA requires pipeline operators to report safety-significant anomalies within 12 hours. NERC CIP requires immediate notification for cybersecurity events that could affect grid reliability. A single AI inference event — detecting a pressure anomaly on a pipeline that feeds three power plants — simultaneously triggers both obligations, with different reporting timelines and different regulatory recipients.",
    iagr: "A single IAGR receipt carries multiple regulatory_refs[]: PHMSA 49 CFR Part 192 AND NERC CIP-007. The IAGR declares the multi-regulatory_conflict: {obligation_1: 'PHMSA 12-hour safety report', obligation_2: 'NERC immediate notification', timeline_conflict: true}. The IAGR does not resolve the conflict — resolution is the operator's legal obligation. The IAGR proves that both obligations were present at inference time, recorded in the tamper-evident chain, so neither can be claimed as undiscovered after the fact.",
  },
  {
    scenario: "A bridge over a critical water supply — FHWA + EPA overlap",
    problem: "A bridge carrying a gas pipeline over a reservoir has a structural AI monitoring system. A crack growth AI event (FHWA jurisdiction) could, if the bridge fails, release pipeline contents into the reservoir (EPA Safe Drinking Water Act jurisdiction). The structural AI flagged a below-threshold RUL estimate. The pipeline operator and the bridge owner are different entities. The FHWA reporting chain and the EPA Safe Drinking Water Act reporting chain are separate.",
    iagr: "IAGR for the structural AI event carries FHWA as the primary regulatory reference. Because the bridge carries critical pipeline infrastructure, the authorization (issued by the licensed structural engineer) declares secondary_regulatory_refs[]: ['EPA SDWA', 'pipeline_operator_id']. The IAGR's distribution list at issuance includes the pipeline operator's IAGR notification endpoint — so when the structural AI flags a below-threshold RUL, the pipeline operator receives the IAGR notification automatically, not through a human intermediary who might delay or fail to relay.",
  },
  {
    scenario: "AI seismic classification triggers school evacuation — USGS + state authority",
    problem: "ShakeAlert AI classifies a P-wave at 5.8 magnitude. The actuator command triggers school evacuation protocols in three counties. The triggering AI was authorized by the USGS network operator. The school evacuation authority rests with three county OES directors. If the AI classification was wrong (FALSE_POSITIVE), the liability question is: whose authorization authorized the AI to trigger a school evacuation?",
    iagr: "IAGR for the ShakeAlert actuator command carries: USGS authorization for the AI classifier, AND county OES authorization for actuator commands in each county's jurisdiction. The AMAR-equivalent for seismic AI must explicitly list each authorized actuator class (gas shutoffs / elevator braking / school evacuation protocols) and the authorization authority for each. A school evacuation trigger that was not explicitly in the AI's authorized actuator class generates IAGR ACTUATOR_OUT_OF_SCOPE — flagging that the actuator command exceeded the AI's declared authorization scope.",
  },
];

/* ─── IAGR receipt fields ────────────────────────────────────────────────────── */
const IAGR_FIELDS = [
  { field: "iagr_id",               type: "UUID",       note: "Unique per AI inference event on an infrastructure asset" },
  { field: "chain_receipt_hash",     type: "hash",       note: "Hash of the sealed sensor data chain receipt this AI event analyzed — links IAGR to the Power Grid / Pipeline / Bridge / Seismic chain" },
  { field: "infrastructure_scope",   type: "string",     note: "Physical asset scope: grid region ID / pipeline segment ID / NBI bridge structure number / seismic zone code" },
  { field: "operator_credential",    type: "hash",       note: "The licensed operator's credential that authorized this AI for this asset scope (PE license hash / NERC registration / PHMSA operator ID)" },
  { field: "ai_model_id",            type: "hash",       note: "Weight hash of the inference model — same construction as AIGR model_id" },
  { field: "validated_envelope",     type: "struct",     note: "The declared validation scope of this model: structural class / geology type / frequency range / pressure range within which the model was validated" },
  { field: "regulatory_refs[]",      type: "array",      note: "Primary and secondary regulatory frameworks that apply to this AI inference event: NERC CIP / PHMSA / FHWA / USGS / EPA / state authority" },
  { field: "inference_confidence",   type: "float[0,1]", note: "AI output confidence — same construction as AIGR. Below confirmation_threshold: HUMAN_REVIEW_REQUIRED flag" },
  { field: "scope_flags[]",          type: "enum[]",     note: "ENVELOPE_EXCEEDED / ACTUATOR_OUT_OF_SCOPE / CONFIDENCE_BELOW_THRESHOLD / MULTI_REGULATORY_CONFLICT / AUTHORIZATION_EXPIRED" },
  { field: "multi_regulatory_conflict", type: "struct",  note: "When present: lists the conflicting obligations, their respective timelines, and the regulatory recipients — declared but not resolved" },
  { field: "distribution_list[]",    type: "array",      note: "Regulatory and operational recipients who should receive this IAGR notification: primary regulator endpoint + secondary_regulatory_refs recipients" },
  { field: "iagr_signature",         type: "P-256",      note: "Signed by the operator_credential that authorized the AI for this asset scope" },
];

function DomainCard({ d, open, toggle }: { d: typeof DOMAINS[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="text-[11px] font-mono font-bold text-foreground">{d.domain}</div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div className="flex items-center gap-2">
            <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400">Regulatory basis</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{d.regulatory}</p>
          </div>
          <div className="border-l-2 border-amber-500/40 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">AI use in this domain</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{d.aiUse}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">What the chain seals — what it doesn't govern</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{d.gap}</p>
            </div>
            <div>
              <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">IAGR answer for this domain</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{d.iagr}</p>
            </div>
          </div>
          <Link href={d.chain} className="inline-block text-[8px] font-mono uppercase tracking-widest border border-border/60 text-muted-foreground hover:border-primary hover:text-primary transition-colors px-3 py-1 rounded">
            {d.chainLabel} →
          </Link>
        </div>
      )}
    </div>
  );
}

export default function InfrastructureAiGovernance() {
  const [openDomain, setOpenDomain] = useState<number | null>(0);
  const [openCase, setOpenCase] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            INFRASTRUCTURE AI GOVERNANCE · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/power-grid-chain"  className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Power Grid →</Link>
            <Link href="/pipeline-leak-chain" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Pipeline →</Link>
            <Link href="/bridge-chain"      className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Bridge →</Link>
            <Link href="/seismic-chain"     className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Seismic →</Link>
            <Link href="/ai-inference-governance" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: CISA / DOE / DOT / FERC / PHMSA / FHWA / USGS / State OES · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Critical Infrastructure AI Governance Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Four Infrastructure Chains Seal Sensor Data. None Govern the AI That Analyzes It — IAGR Applies the AIGR Chain Model Across Power Grid, Pipeline, Bridge, and Seismic Domains Simultaneously
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-IAGR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#315 IAGR · PCM-CCII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: Power Grid · Pipeline · Bridge · Seismic Chains → AIGR (GP-#310) · NIST AI RMF</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The bridge this page closes</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Every critical infrastructure domain now uses AI-assisted analysis: AI anomaly detectors on power grids, AI leak classifiers on pipelines, AI remaining-useful-life models on bridges, AI P-wave classifiers for seismic early warning. The sensor data chains (Power Grid, Pipeline, Bridge, Seismic) prove the sensor data was not tampered with. <span className="text-foreground font-bold">None of them govern the AI that analyzed that data.</span> IAGR applies the same four-level authorization gap analysis that AIGR applies to military AI inference — to civilian infrastructure AI inference — across four regulatory frameworks simultaneously.
            </p>
          </div>
        </div>

        {/* The four authorization levels for infrastructure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§1 — The Same Four Authorization Levels, Four Regulatory Domains</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The authorization gap analysis from AIGR (GP-#310) applies directly to critical infrastructure: organizational policy (NERC CIP / PHMSA / FHWA / USGS standards), AI model certification (NIST AI RMF GOVERN/MANAGE/MEASURE), operational authorization (who authorized this AI for this asset), real-time inference (the inference event itself — still ungoverned). The IAGR closes level 4 across all four domains.
          </p>
          <div className="space-y-1.5">
            {DOMAINS.map((d, i) => (
              <DomainCard key={d.domain} d={d} open={openDomain === i} toggle={() => setOpenDomain(openDomain === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* IAGR receipt structure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — IAGR Receipt Structure (GP-#315 · PCM-CCII)</div>
          <IPNotice context="IAGR receipt field architecture" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The IAGR receipt binds the sealed sensor data chain receipt, the AI inference event, the regulatory framework, and the operator's authorization in a single tamper-evident package. The key structural difference from AIGR: <span className="text-foreground font-bold">multi-regulatory framework references</span> — a single inference event may simultaneously trigger obligations under multiple regulatory frameworks, each with different reporting timelines and recipients.
          </p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span>
              <span className="col-span-2">Type</span>
              <span className="col-span-6">Purpose</span>
            </div>
            {IAGR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.type}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-regulatory IAGR */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — Multi-Regulatory IAGR — When One Inference Event Triggers Multiple Frameworks</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-sky-500/40 text-sky-400 px-1.5 py-0.5 rounded shrink-0">novel scope</span>
          </div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-4 mb-4">
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Critical infrastructure is not siloed. A natural gas pipeline serves power plants. A bridge carries a pipeline. A seismic event triggers both emergency management and utility protocols. When AI inference events occur at these intersections, a single event can simultaneously trigger obligations under multiple regulatory frameworks with conflicting requirements. The IAGR declares these conflicts — it does not resolve them. Resolution is a human legal obligation. The IAGR's contribution: neither framework can later claim the conflict was undiscovered at inference time.
            </p>
          </div>
          <div className="space-y-1.5">
            {MULTI_REG_CASES.map((c, i) => (
              <div key={c.scenario} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenCase(openCase === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{c.scenario}</div>
                  {openCase === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openCase === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">The regulatory conflict</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.problem}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">IAGR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.iagr}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Chain connection map */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Chain Connection — IAGR Above the Sensor Chains</div>
          <div className="space-y-1.5">
            {[
              { layer: "Sensor data chains (Power Grid / Pipeline / Bridge / Seismic)", role: "Seal sensor readings at the source: PMU samples, acoustic emissions, strain events, P-wave onset. Prove the data was not tampered with en route to the analysis system. This is the data integrity layer." },
              { layer: "AI inference layer (the gap)", role: "The AI anomaly detector, classifier, or predictor that analyzes the sealed sensor data. This layer currently has no governance chain — no record of who authorized the model, what its validated envelope is, or what its confidence was at inference time." },
              { layer: "IAGR — infrastructure AI governance (GP-#315 · PCM-CCII)", role: "Sits above the sensor chain and governs the AI inference layer. Binds: the sealed sensor data chain receipt, the AI model's authorization, the regulatory framework, the inference event, and any multi-regulatory conflicts. The IAGR receipt links to the sensor chain receipt — the full chain from sensor to AI inference to regulatory notification is reconstructable." },
              { layer: "Regulatory distribution (NERC / PHMSA / FHWA / USGS / state)", role: "The IAGR's distribution_list[] routes the governance receipt to each regulatory recipient automatically. Each regulator receives the IAGR for events in their jurisdiction — without relying on the operator to manually identify the relevant regulator and timeline." },
            ].map((c, i, arr) => (
              <div key={c.layer} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-6 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-mono font-bold ${i === 2 ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'} ${i === 1 ? 'border border-red-500/50' : ''}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[10px] font-mono font-bold mb-1 ${i === 2 ? 'text-primary' : i === 1 ? 'text-red-400/80' : 'text-foreground'}`}>{c.layer}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* NIST AI RMF binding */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — NIST AI RMF Binding — One Framework, Four Domains</div>
          <div className="border border-border/60 rounded p-5">
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
              NIST AI RMF applies to all federal agency AI systems and any AI system subject to federal regulation — which includes AI used in NERC CIP-regulated grid operations, PHMSA-regulated pipeline operations, FHWA-regulated bridge inspection, and USGS-operated seismic networks. The four NIST AI RMF core functions map to IAGR as follows:
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { fn: "GOVERN", note: "The operator_credential in IAGR is the governance evidence — it proves the organization has established clear accountability for AI use on this asset. The validated_envelope declaration is the governance scope." },
                { fn: "MAP", note: "The regulatory_refs[] field maps the AI use to the applicable regulatory contexts. The multi_regulatory_conflict field identifies where framework requirements conflict — a MAP-level output." },
                { fn: "MEASURE", note: "The inference_confidence field is the per-event measurement. The scope_flags[] are measurement-level findings: ENVELOPE_EXCEEDED is a measurement that the AI operated outside its validated range." },
                { fn: "MANAGE", note: "The distribution_list[] is the management response — routing IAGR receipts to the appropriate regulatory recipient triggers the organization's governance response process. HUMAN_REVIEW_REQUIRED is a manage-level flag." },
              ].map(r => (
                <div key={r.fn} className="border border-border/40 rounded p-3">
                  <div className="text-[9px] font-mono font-bold text-primary mb-1">NIST AI RMF — {r.fn}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The sensor chain proves the data was real. IAGR proves the AI that analyzed it was authorized to do so.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            IAGR requires no changes to the sensor data chains (Power Grid, Pipeline, Bridge, Seismic). It takes the chain receipt as an input — binding its hash in the chain_receipt_hash field. Integration scope is a software interface between the AI inference system and the IAGR issuance agent. The operator's existing regulatory credentials are the authorization root — no new credential infrastructure is required.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Infrastructure AI Governance Integration Scope
            </a>
            <Link href="/power-grid-chain"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Power Grid →</Link>
            <Link href="/pipeline-leak-chain" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Pipeline →</Link>
            <Link href="/bridge-chain"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Bridge →</Link>
            <Link href="/seismic-chain"     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Seismic →</Link>
            <Link href="/ai-inference-governance" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-IAGR-001 Rev A · 2026</div>
          <div>GP-#315 (IAGR): preparing stage — not yet filed. Regulatory citations (NERC CIP-007/012/013, PHMSA 49 CFR Part 192/195, FHWA 23 CFR Part 650, USGS ShakeAlert operational standards) are public regulatory documents cited as the frameworks within which AI is used — IAGR does not claim compliance with these frameworks, it provides a governance chain mechanism applicable within them. The I-35W collapse and 2003 Northeast blackout are cited as historical events from public NTSB/FERC records, not as AI governance failures (AI was not involved) — they are cited to establish the stakes of the domain.</div>
          <div>Multi-regulatory conflict declaration is the key novel scope: IAGR does not resolve conflicting regulatory obligations, it creates a tamper-evident record that both obligations existed at inference time. Resolution is the operator's legal obligation, not the chain's function. PCM-CCII = PCM Roman numeral 202 (CC = 200, CCII = 202).</div>
        </div>
      </div>
    </div>
  );
}
