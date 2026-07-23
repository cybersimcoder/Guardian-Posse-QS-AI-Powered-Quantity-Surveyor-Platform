/**
 * /ai-inference-governance
 * AI Inference Governance Receipt (AIGR) — GP-#310 · PCM-CXCVII
 *
 * The bridge between the media chain (TFC/ASR/VFA/ROCR) and AI governance
 * frameworks (NIST AI RMF / DoD AI Principles / EU AI Act).
 *
 * The media chain captures what the AI saw and decided.
 * The AIGR binds that decision to the governance framework that authorized it.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  ShieldCheck, Layers, Brain, FileCheck,
  ChevronDown, ChevronUp, AlertTriangle, ArrowRight, Target
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The governance gap ────────────────────────────────────────────────────── */
const GOVERNANCE_GAP = [
  {
    framework: "NIST AI RMF — GOVERN 1.1",
    requirement: "Policies, processes, procedures and practices across the organization related to the mapping, measuring, and managing of AI risks are in place, transparent, and implemented effectively.",
    gap: "Governance policies exist at the organizational level — they don't descend to the individual inference event. When an AI classifier in an IVAS headset designates a thermal hotspot as a hostile combatant, no mechanism links that inference event back to the governing policy that authorized this use of this model on this data type.",
    aigr: "The AIGR binds each inference event to the policy authority that authorized it: policy document hash, policy version, authorized use-case scope, and the authorizing official's credential. The governance policy is no longer organizational — it is per-inference.",
  },
  {
    framework: "NIST AI RMF — MEASURE 2.5",
    requirement: "The AI system to be deployed, including AI system components, is demonstrated to be valid and reliable through systematic evaluation.",
    gap: "Validation and reliability testing occurs pre-deployment. Once deployed, the model operates in field conditions that may differ from the test distribution. There is no mechanism to detect inference events that fall outside the model's validated operating envelope — and no record of whether a specific decision was made inside or outside that envelope.",
    aigr: "The AIGR binds the model's validated operating envelope parameters (input distribution bounds, sensor modality, environmental conditions) alongside each inference event. An inference event where the input falls outside the validated envelope is flagged — not suppressed, declared. The LOAC review board can determine: 'this classification was made outside the model's validated operating envelope.'",
  },
  {
    framework: "DoD AI Principles — TRACEABLE",
    requirement: "DoD AI engineering discipline will be sufficiently transparent so that outputs can be audited. DoD will develop AI features that support appropriate human mechanisms to oversee the functioning of AI systems.",
    gap: "'Auditable' in practice means: you can audit what the model was trained on and what it was tested on. It does not mean you can audit what the model actually saw at a specific moment in an ISR mission, what it decided, and what confidence it reported — because that real-time inference record doesn't exist in any chain-of-custody format.",
    aigr: "The AIGR creates the real-time inference audit record that 'traceable' requires but doesn't specify how to produce. Each inference event: input feature hash, model version, classification output, confidence distribution, timestamp, and mission context identifier. The inference record is tamper-evident and linked to the chain of custody of the media that generated the features.",
  },
  {
    framework: "DoD AI Principles — GOVERNABLE",
    requirement: "The DoD will design and engineer AI capabilities to fulfill their intended functions while possessing the ability to detect and avoid unintended harm or subversion and to disengage or deactivate deployed systems that demonstrate unintended behavior.",
    gap: "Disengagement and deactivation are human-scale governance decisions. No mechanism currently connects an anomalous inference event (unexpected confidence distribution, out-of-distribution input, unexpected classification) to a real-time governance trigger. By the time an anomalous inference is detected in post-mission review, the decision has already been made.",
    aigr: "The AIGR includes a real-time anomaly flag: NOMINAL, BOUNDARY (input near the edge of the validated envelope), OUT_OF_DISTRIBUTION, or CONFIDENCE_ANOMALY (output confidence distribution is inconsistent with the model's historical baseline). The flag is propagated to the ROCR overlay receipt — the operator's headset can display the governance status of each AI overlay in real time.",
  },
  {
    framework: "EU AI Act — Article 9 (High-Risk AI Systems)",
    requirement: "High-risk AI systems shall be subject to a risk management system consisting of a continuous iterative process run throughout the entire lifecycle of the high-risk AI system.",
    gap: "Lifecycle risk management is documented at deployment. 'Continuous' in the EU AI Act context means periodic review — not per-inference monitoring. A VR overlay AI system used in law enforcement or border control (CBP / USCG) is a high-risk system under Article 6 Annex III — but the 'continuous monitoring' requirement has no specified mechanism for real-time per-inference risk events.",
    aigr: "The AIGR provides the per-inference risk event record that continuous monitoring requires. Out-of-distribution inputs, confidence anomalies, and envelope breaches are flagged and recorded at inference time — not reconstructed from post-mission telemetry. The AIGR chain is the continuous monitoring record.",
  },
  {
    framework: "EU AI Act — Article 13 (Transparency and Provision of Information)",
    requirement: "High-risk AI systems shall be designed and developed in such a way to ensure that their operation is sufficiently transparent to enable users to interpret the system's output and use it appropriately.",
    gap: "Transparency at the system level (model cards, capability documentation) exists. Transparency at the individual output level — what the model saw, what it weighted, why it classified this object as hostile — is either absent or expressed as explanation text that is not bound to the chain of custody.",
    aigr: "The AIGR binds per-inference explainability metadata when the model supports it: top feature importances, attention region hash (for vision models — a hash of the salience map), and the confidence interval for the classification. The explainability binding is not claimed to be a complete causal explanation — it is the model's declared reasoning, anchored to the inference event.",
  },
];

/* ─── Multi-model inference chain problem ───────────────────────────────────── */
const MULTI_MODEL_CHAIN = [
  {
    n: "01",
    model: "EO object detector",
    input: "VFA ORIGINAL frame (verified drone video)",
    output: "Candidate object bounding boxes + class labels",
    chain: "CRTA-E chain head from drone → VFA chain head → object detector input",
    risk: "If the EO object detector misclassifies, all downstream models operate on a false premise. The classification error propagates silently through the chain.",
    aigr: "AIGR receipt: model ID + version, input VFA frame hash, output bounding box set hash, confidence per detection, anomaly flag.",
  },
  {
    n: "02",
    model: "Thermal cross-validator",
    input: "EO bounding boxes projected onto TFC FLIR frame",
    output: "Thermal signature confirmation / rejection per bounding box",
    chain: "TFC chain head → projected EO bounding box → thermal cross-validator input",
    risk: "The thermal cross-validator's output depends on the EO bounding box projection. A projection error (different zoom level, parallax offset) produces a cross-validation against the wrong thermal region. No current chain tracks the projection step.",
    aigr: "AIGR receipt: thermal cross-validator model ID, input TFC chain head + EO bounding box hash, projection parameters hash, confirmation/rejection per object + confidence, anomaly flag.",
  },
  {
    n: "03",
    model: "Acoustic correlator (if ASR active)",
    input: "ASR classification output + EO/FLIR candidate objects",
    output: "Acoustic-visual correlation — does this object match an acoustic signature?",
    chain: "ASR chain head → acoustic correlator → EO/FLIR candidate list",
    risk: "The acoustic correlator is matching a beamformed, processed audio signature against a visual bounding box. If the beamforming direction doesn't match the visual object's location, the correlation is spurious. The ASR chain proves the beamforming direction — but the correlator's spatial matching logic is unanchored.",
    aigr: "AIGR receipt: correlator model ID, input ASR chain head + spatial bearing claim + EO candidate hash, correlation score + spatial offset, anomaly flag.",
  },
  {
    n: "04",
    model: "Threat synthesizer",
    input: "EO + thermal + acoustic outputs → multi-modal threat assessment",
    output: "Threat classification: HOSTILE / NEUTRAL / UNKNOWN + confidence",
    chain: "All upstream AIGR receipts → threat synthesizer input hash → final classification",
    risk: "The synthesizer combines outputs from potentially flawed upstream models without visibility into which models were the primary contributors to the final classification. If confidence in one modality is low, the synthesizer may still produce high overall confidence — obscuring the weakness.",
    aigr: "AIGR receipt: synthesizer model ID, input multi-modal AIGR chain head (binding all upstream receipts), per-modality contribution weight, final threat classification + confidence distribution, per-modality confidence, anomaly flag. This is the AIGR chain head — the receipt that the ROCR overlay binding references.",
  },
];

/* ─── AIGR construction ─────────────────────────────────────────────────────── */
const AIGR_CONSTRUCTION = [
  "At each AI model in the inference chain, the AI node issues an AIGR receipt at inference time — not post-mission. The receipt is issued before the model output is used downstream. The inference event is atomic: the receipt is either issued correctly or the output is not passed to the next stage.",
  "Each AIGR receipt binds: model ID (not display name — the cryptographic hash of the model weights file), model version tag, input feature hash (SHA-256 of the feature vector or image patch presented to the model), output classification and confidence distribution (not just the argmax — the full distribution is hashed), inference timestamp (nanosecond precision), mission context identifier (mission ID + sortie ID + operator ID), and anomaly flag.",
  "The anomaly detection runs inline at inference: input features are compared against the model's declared operating envelope (stored as a compact envelope description signed at certification time). If the input falls outside the envelope, the AIGR receipt carries OUT_OF_DISTRIBUTION. The inference proceeds — no output is suppressed — but the anomaly is declared and propagates to downstream receipts.",
  "For multi-model chains (EO detector → thermal cross-validator → acoustic correlator → threat synthesizer), each stage's AIGR receipt references the prior stage's AIGR receipt hash. The full inference chain is a linked AIGR chain — identical construction to the CRTA chain model. Any break in the AIGR chain (missing receipt, mismatched hash) is detectable.",
  "The AIGR chain head — the final synthesizer's receipt — is the identifier that the ROCR overlay receipt references when binding an AI-generated overlay to its source. ROCR carries AIGR chain head hash. Review authorities can trace: 'this overlay was produced by this AIGR chain, with this anomaly status, referencing these media chain inputs.'",
  "Governance policy binding: at receipt issuance, the AIGR node checks the active governance policy for this AI system (policy document hash stored in the enrolled policy registry). The policy specifies: authorized sensor modalities, authorized threat categories, authorized operating environments, and the governance tier (pre-authorized / mission-authorized / requires human review). The policy hash and authorized use-case scope are bound into each AIGR receipt.",
];

/* ─── DoD AI Principles mapping ─────────────────────────────────────────────── */
const DOD_MAPPING = [
  { principle: "Responsible", color: "emerald", what: "Human judgment remains in the chain", aigr: "AIGR anomaly flag triggers visible operator warning in ROCR overlay — governance status is surfaced to the human in the loop, not hidden in post-mission telemetry." },
  { principle: "Equitable", color: "sky", what: "Bias testing and mitigation", aigr: "AIGR binds the certified bias assessment hash from pre-deployment testing. Per-inference: if the input distribution matches a demographic or environmental class where the model has documented bias, the AIGR receipt carries a bias-proximity flag." },
  { principle: "Traceable", color: "violet", what: "Full audit trail from input to output", aigr: "AIGR chain from raw sensor (CRTA-E / TFC / ASR) through each model in the inference chain to the final threat classification. Every step is a signed receipt. The audit trail is cryptographic, not a log." },
  { principle: "Reliable", color: "amber", what: "Operates within validated bounds", aigr: "AIGR envelope check at each inference event. BOUNDARY and OUT_OF_DISTRIBUTION flags surface the reliability boundary in real time. Post-mission: the proportion of inference events flagged OUT_OF_DISTRIBUTION is a reliability metric for the deployment." },
  { principle: "Governable", color: "primary", what: "Can be monitored and disengaged", aigr: "AIGR governance tier binding enables real-time policy enforcement: if a model's governance status changes mid-mission (revoked, suspended), new AIGR receipts carry the updated governance status. The ROCR overlay indicator changes in the headset." },
];

function GovBadge({ framework }: { framework: string }) {
  const color = framework.includes("NIST") ? "text-sky-400 border-sky-500/40"
    : framework.includes("DoD") ? "text-amber-400 border-amber-500/40"
    : "text-violet-400 border-violet-500/40";
  return <span className={`text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 shrink-0 ${color}`}>
    {framework.includes("NIST") ? "NIST AI RMF" : framework.includes("DoD") ? "DoD AI" : "EU AI Act"}
  </span>;
}

export default function AiInferenceGovernance() {
  const [openGap, setOpenGap] = useState<number | null>(0);
  const [openModel, setOpenModel] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AI INFERENCE GOVERNANCE · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/vr-frame-anchor"             className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/thermal-frame-chain"         className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">TFC →</Link>
            <Link href="/vr-ai-accountability"        className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VAAC →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD AI / JAIC / USD(R&E) / SOCOM / CBP / USCG · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">AI Inference Governance Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Bridging the Media Evidence Chain Into the Governance Frameworks That Require It — NIST AI RMF, DoD AI Principles, and EU AI Act Applied at the Inference Event, Not Just at Deployment
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-AIGR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#310 AIGR · PCM-CXCVII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BUILDS ON: ROCR (GP-#305) · TFC (GP-#308) · ASR (GP-#309)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The bridging problem</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              NIST AI RMF says AI systems must be traceable. DoD AI Principles say outputs must be auditable. EU AI Act Article 13 says high-risk systems must be transparent enough for users to interpret outputs. All three frameworks are correct in their requirements. None of them specify a mechanism for applying those requirements at the moment an AI model classifies a thermal hotspot as hostile in an operator's VR headset during an active ISR mission. The <span className="text-primary font-bold">AI Inference Governance Receipt (AIGR)</span> is that mechanism: a per-inference, tamper-evident receipt chain that binds each model in the inference pipeline to the governance attestation that authorized its use — and links the entire inference chain to the media evidence chain that fed it.
            </p>
          </div>
        </div>

        {/* The framework gap */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — What Governance Frameworks Require vs. What Exists Today</div>
          <div className="space-y-1.5">
            {GOVERNANCE_GAP.map((g, i) => (
              <div key={g.framework} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenGap(openGap === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
                >
                  <GovBadge framework={g.framework} />
                  <span className="text-[11px] font-mono font-bold text-foreground flex-1 text-left">{g.framework}</span>
                  {openGap === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openGap === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div className="border-l-2 border-sky-500/40 pl-3">
                      <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Requirement</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed italic">{g.requirement}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap today</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.gap}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">AIGR answer</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.aigr}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* The multi-model problem */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Brain className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§2 — The Multi-Model Inference Chain — Propagation Without Accountability</div>
          </div>
          <div className="border border-red-500/40 bg-red-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">The propagation problem no governance framework addresses</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              In an ISR VR context, AI inference is not a single model — it is a chain. EO object detection → thermal cross-validation → acoustic correlation → threat synthesis. Each model's output is the next model's input. An error at model 1 propagates silently through models 2, 3, and 4. The final threat classification — displayed as an overlay in the operator's headset — carries no indication of which models contributed, what confidence they reported individually, or whether any of them flagged an anomaly. Current governance frameworks validate each model in isolation. They do not govern the chain.
            </p>
          </div>
          <div className="space-y-1.5">
            {MULTI_MODEL_CHAIN.map((m, i) => (
              <div key={m.n} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenModel(openModel === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
                >
                  <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0">{m.n}</span>
                  <span className="text-[11px] font-mono font-bold text-foreground flex-1 text-left">{m.model}</span>
                  <span className="text-[8px] font-mono text-muted-foreground shrink-0">{m.input.split("(")[0].trim()}</span>
                  {openModel === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openModel === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Input</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{m.input}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Propagation risk</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{m.risk}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">AIGR receipt</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{m.aigr}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* AIGR construction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — AIGR Construction (GP-#310 · PCM-CXCVII)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The AIGR applies the CRTA chain model to the AI inference pipeline. Each model in the chain issues a receipt at inference time. The AIGR chain head is the terminal receipt that the ROCR overlay binding references. The entire chain — from raw sensor to overlay annotation — is a single receipt chain.
          </p>
          <div className="space-y-2">
            {AIGR_CONSTRUCTION.map((step, i) => (
              <div key={i} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{step}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Media chain mapping */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Media Chain as AI Governance Evidence</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The AIGR does not stand alone — it binds to the media chain receipts that provided the AI's input. The combined chain is the complete governance evidence package.
          </p>
          <div className="space-y-1.5">
            {[
              { receipt: "CRTA-E (GP-#01/#02)", role: "AI input provenance — EO", detail: "The VeriGate frame chain proves the EO image presented to the AI object detector was not tampered or synthetic. The AIGR binds the CRTA-E frame hash as the input provenance anchor. AI traceability requires knowing the input was genuine — CRTA-E proves it." },
              { receipt: "TFC (GP-#308)", role: "AI input provenance — FLIR", detail: "The Thermal Frame Chain proves the FLIR image presented to the thermal cross-validator underwent the declared processing pipeline (NUC table version, emissivity profile, AGC parameters, palette). The AIGR binds the TFC chain head. If the thermal cross-validator's input was affected by an out-of-spec AGC window, the TFC record surfaces it." },
              { receipt: "ASR (GP-#309)", role: "AI input provenance — Acoustic", detail: "The Acoustic Sensor Receipt proves the acoustic features presented to the acoustic correlator came from a declared, unmodified signal processing chain. The noise reduction algorithm, beamforming direction, and classifier model version are all bound. The AIGR binds the ASR chain head for acoustic-modal inference events." },
              { receipt: "ROCR (GP-#305)", role: "AI output delivery", detail: "The Render Overlay Chain Receipt is where the AIGR chain head becomes visible to the operator — each overlay element carries its AIGR chain head hash. The ROCR closes the loop: from raw sensor through AI inference through governance attestation to operator display." },
              { receipt: "GAR (GP-#306)", role: "Operator perception attestation", detail: "The Gaze Attestation Receipt proves whether the operator actually saw the AI-generated overlay at decision time. AIGR + ROCR + GAR together answer: 'was this AI classification presented to the operator, was it in the operator's verified gaze path, and did the governance framework authorize this model for this use case?'" },
            ].map(r => (
              <div key={r.receipt} className="border border-border/60 rounded p-4 grid grid-cols-4 gap-3 items-start">
                <div>
                  <div className="text-[9px] font-mono font-bold text-primary">{r.receipt}</div>
                  <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{r.role}</div>
                </div>
                <p className="col-span-3 text-[9px] font-mono text-muted-foreground leading-relaxed">{r.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* DoD AI Principles mapping */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — DoD AI Principles — What AIGR Provides for Each Principle</div>
          <div className="space-y-2">
            {DOD_MAPPING.map(p => (
              <div key={p.principle} className="border border-border/60 rounded p-4">
                <div className="flex items-center gap-3 mb-2">
                  <span className={`text-[9px] font-mono font-bold border rounded px-2 py-0.5 text-${p.color}-400 border-${p.color}-500/40`}>{p.principle}</span>
                  <span className="text-[9px] font-mono text-muted-foreground">{p.what}</span>
                </div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.aigr}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Honest scope */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — Honest Scope — What AIGR Does and Does Not Prove</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "AIGR proves", items: ["The model version that produced this classification", "The input data hash that was presented to the model", "The confidence distribution at inference time", "Whether the input was within the model's validated envelope", "The governance policy that authorized this model for this use case", "The timestamp of the inference event to nanosecond precision"] },
              { label: "AIGR does not prove", items: ["That the classification was correct", "That the model is certified for this specific target class beyond its declared scope", "That the governance policy itself was the right policy for this situation", "That explainability metadata (feature importances, attention maps) reflects true causation in the model's reasoning — it reflects the declared explanation method", "That the sensor data was accurate (TFC/ASR/CRTA-E prove the processing chain, not ground truth)"] },
            ].map(c => (
              <div key={c.label} className="border border-border/60 rounded p-4">
                <div className={`text-[9px] font-mono font-bold mb-2 ${c.label.includes("does not") ? "text-amber-400" : "text-emerald-400"}`}>{c.label}</div>
                <ul className="space-y-1">
                  {c.items.map((item, i) => (
                    <li key={i} className="flex gap-2 text-[9px] font-mono text-muted-foreground leading-relaxed">
                      <span className={`shrink-0 ${c.label.includes("does not") ? "text-amber-400/40" : "text-emerald-400/40"}`}>·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The governance frameworks are right. The mechanism was missing. AIGR is the mechanism.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            AIGR requires no changes to the underlying AI models — it instruments the inference pipeline at each model's output stage. It runs as a software agent at the inference node, issuing receipts before passing outputs downstream. For multi-model chains, each model's AIGR agent is independent — the chain is formed by linking receipts, not by modifying models. VAAC (GP-#311) extends this chain into the VR headset.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Governance Integration Scope
            </a>
            <Link href="/vr-ai-accountability"       className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VAAC — VR Extension →</Link>
            <Link href="/vr-frame-anchor"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VFA →</Link>
            <Link href="/thermal-frame-chain"         className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">TFC →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-AIGR-001 Rev A · 2026</div>
          <div>GP-#310 (AIGR): preparing stage — not yet filed. NIST AI RMF citations reference NIST AI 100-1 (2023). DoD AI Principles references the DoD Directive on AI (2019, updated 2022). EU AI Act references the adopted text (2024). Framework requirement text is paraphrased for context — consult source documents for exact regulatory language.</div>
          <div>AIGR explainability binding (feature importances, attention region hash) is presented as "the model's declared reasoning" — this is not claimed to be a complete causal account of the model's decision, which is an open research problem. The binding anchors the explanation that was available and declared at inference time.</div>
        </div>
      </div>
    </div>
  );
}
