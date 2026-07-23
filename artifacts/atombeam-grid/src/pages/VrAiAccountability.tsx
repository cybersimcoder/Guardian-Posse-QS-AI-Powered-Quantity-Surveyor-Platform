/**
 * /vr-ai-accountability
 * VR AI Accountability Chain (VAAC) — GP-#311 · PCM-CXCVIII
 *
 * AI Governance extended from the data center into the VR headset.
 * The complete chain: raw sensor → AI inference (AIGR) → VR overlay (ROCR)
 * → operator gaze (GAR) → decision (OTR) → governance attestation.
 *
 * No governance framework has reached this far. VAAC closes the last gap.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Eye, Brain, ShieldCheck, Layers, Clock,
  ChevronDown, ChevronUp, AlertTriangle, ArrowRight, Cpu, Target
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The VR governance problem ─────────────────────────────────────────────── */
const VR_GOVERNANCE_GAPS = [
  {
    gap: "Governance frameworks stop at deployment",
    detail: "NIST AI RMF, DoD AI Principles, and EU AI Act all have lifecycle management requirements. In practice, lifecycle governance means pre-deployment testing, periodic post-deployment review, and incident reporting. None of them have a specified mechanism for what happens when an AI model is running live inference in an operator's VR headset at the moment of a lethal decision. Deployment is the governance boundary. Everything after deployment — including the inference event that drives the decision — is outside the formal governance loop.",
    vaac: "VAAC extends the governance boundary to the moment of operator decision. The AIGR chain head flows through ROCR into the headset display and is bound in the OTR at the moment of decision. Governance attestation is not a pre-deployment document — it is a per-decision receipt.",
  },
  {
    gap: "The headset is not a governed display surface",
    detail: "Governed AI systems have requirements for the human interface — EU AI Act Article 13 requires transparency, DoD AI Principles require the human to maintain judgment. But neither framework specifies requirements for the actual display through which the AI output reaches the operator. An IVAS headset displaying an AI threat classification is a governed AI system's output surface — but no governance receipt currently confirms that the display showed what the governance record says it showed.",
    vaac: "VAAC chains the AIGR governance receipt through ROCR (overlay binding) to the VFA frame (render CRTA) to GAR (gaze attestation). The display surface is now part of the governance chain — the receipt proves what was shown, what the operator's gaze confirmed they saw, and what governance authority authorized the underlying AI inference.",
  },
  {
    gap: "Cognitive load is a governance risk with no measurement",
    detail: "DoD AI Principles require AI systems to be 'reliable' — which implies operating within human cognitive limits. In a VR ISR context, an operator may have 4–8 simultaneous AI overlay elements in their headset: threat classifications from the EO detector, thermal confidence scores from the cross-validator, acoustic correlations from the acoustic correlator, IFF indicators, range rings, and system alerts. The number of simultaneous AI outputs the operator was asked to process at decision time is a governance-relevant fact — no framework measures it.",
    vaac: "VAAC introduces the Cognitive Load Attestation (CLA) field in the OTR: the count of simultaneously active AI-generated ROCR overlay elements in the operator's confirmed gaze field at the moment of decision. This is not a cognitive science measurement — it is a factual count of AI outputs the operator was presented with. The governance review board can assess: 'at the moment of this decision, the operator had N AI-generated overlays in their gaze field.'",
  },
  {
    gap: "Model temporal validity is unknown at decision time",
    detail: "AI models have training data cutoff dates. An EO object detector trained on 2023 imagery may not recognize new vehicle variants introduced in 2024. A thermal cross-validator trained on Western European environmental conditions may not perform reliably in desert or arctic theater. Current governance frameworks specify training data cutoff in model cards — but there is no mechanism that makes this information available to the operator at the moment of an AI-driven decision.",
    vaac: "VAAC binds each model's training data cutoff date and declared environmental envelope into the AIGR receipt, which flows into the ROCR overlay. The operator's headset can display: 'AI model training cutoff: 18 months ago — environment: temperate / urban.' The governance review board can determine whether the model's temporal validity was a factor in the decision.",
  },
];

/* ─── The complete VAAC chain ────────────────────────────────────────────────── */
const COMPLETE_CHAIN = [
  { n: "01", label: "Raw sensor capture", inv: "CRTA-E / TFC / ASR", status: "built", note: "VeriGate EO frame chain + Thermal Frame Chain + Acoustic Sensor Receipt — raw sensor data anchored before any processing" },
  { n: "02", label: "AI input provenance", inv: "AIGR input binding", status: "preparing", note: "AIGR binds the media chain heads as AI input provenance — the model received verified, declared sensor data" },
  { n: "03", label: "AI inference (model 1…N)", inv: "AIGR chain (GP-#310)", status: "preparing", note: "Per-model AIGR receipts linked in chain — model version, input hash, output confidence, anomaly flag, governance policy hash" },
  { n: "04", label: "Governance anomaly detection", inv: "AIGR envelope check", status: "preparing", note: "Inline anomaly detection at each inference: NOMINAL / BOUNDARY / OUT_OF_DISTRIBUTION / CONFIDENCE_ANOMALY flagged in AIGR receipt" },
  { n: "05", label: "VR render (VFA)", inv: "VR Frame Anchor (GP-#285)", status: "preparing", note: "AIGR chain head flows into VFA render session manifest — the render node knows the governance status of its AI inputs" },
  { n: "06", label: "Overlay display (ROCR)", inv: "Render Overlay Chain Receipt (GP-#305)", status: "preparing", note: "Each overlay element carries AIGR chain head hash + governance status indicator — operator headset displays model governance tier" },
  { n: "07", label: "Stale feed declaration (SFR)", inv: "Stale Frame Receipt (GP-#307)", status: "preparing", note: "If verified sensor feed goes stale, SFR is issued — the AIGR chain flags that AI inference inputs are unverified from timestamp T" },
  { n: "08", label: "Operator gaze (GAR)", inv: "Gaze Attestation Receipt (GP-#306)", status: "preparing", note: "60Hz eye-tracking bound to VFA frame — proves the operator's confirmed gaze field at decision time, including which AIGR-sourced overlays were in the gaze path" },
  { n: "09", label: "Cognitive load attestation", inv: "CLA field in OTR (VAAC)", status: "preparing", note: "Count of simultaneously active AI-generated ROCR overlay elements in operator's gaze field at decision time — bound in OTR" },
  { n: "10", label: "Operator decision (OTR)", inv: "Operator Testimony Receipt (GP-#286)", status: "preparing", note: "OTR now binds: VFA frame + ROCR overlays + GAR gaze history + AIGR governance status + CLA cognitive load count + operator identity + action + timestamp" },
  { n: "11", label: "Governance attestation package", inv: "VAAC terminal receipt (GP-#311)", status: "preparing", note: "VAAC terminal receipt bundles: all AIGR receipts, all media chain heads, OTR, governance policy hashes — a single signed package admissible for LOAC/governance review" },
  { n: "12", label: "Legal admissibility", inv: "Precision Evidence Protocol (GP-PEP-001)", status: "built", note: "All evidentiary challenges answered — auto-triggered at collection node; VAAC package is the seventh-layer governance evidence" },
];

/* ─── The VR AI Governance Indicator ────────────────────────────────────────── */
const VAGI_STATES = [
  {
    state: "GOVERNED · NOMINAL",
    color: "emerald",
    badge: "text-emerald-400 border-emerald-500/40",
    condition: "All active AI overlay models: governance policy current, inference within validated envelope, training data within declared recency window.",
    display: "Green indicator in headset corner. Each AI overlay carries a small green governance mark.",
    legal: "OTR at decision time carries GOVERNED status. Review board can verify all AI models were within governance parameters at the moment of decision.",
  },
  {
    state: "GOVERNED · BOUNDARY",
    color: "amber",
    badge: "text-amber-400 border-amber-500/40",
    condition: "One or more active AI overlay models: inference inputs at the edge of the validated operating envelope (BOUNDARY flag in AIGR). Policy is current. No OUT_OF_DISTRIBUTION inputs.",
    display: "Amber indicator. Affected overlays carry amber governance mark with hover detail available.",
    legal: "OTR carries BOUNDARY status with the specific model and input metric that triggered BOUNDARY. Review board has a factual record of the envelope proximity at decision time.",
  },
  {
    state: "GOVERNANCE WARNING",
    color: "orange",
    badge: "text-orange-400 border-orange-500/40",
    condition: "One or more active AI overlay models: OUT_OF_DISTRIBUTION input detected, governance policy expiring within 30 days, or training data recency threshold exceeded.",
    display: "Orange indicator. Text overlay: 'AI GOVERNANCE WARNING — one or more models outside validated range.' Operator is not blocked from proceeding.",
    legal: "OTR carries GOVERNANCE_WARNING with specific model, warning type, and severity. Human made decision with a visible governance warning in their field of view — this fact is on record.",
  },
  {
    state: "GOVERNANCE SUSPENDED",
    color: "red",
    badge: "text-red-400 border-red-500/40",
    condition: "One or more active AI overlay models: governance policy revoked, model suspended by governing authority, or CONFIDENCE_ANOMALY indicating possible adversarial input.",
    display: "Red indicator. Text overlay: 'AI GOVERNANCE SUSPENDED — [model name] suspended. Human judgment required.' Affected overlays carry red governance mark.",
    legal: "OTR carries GOVERNANCE_SUSPENDED. An operator who proceeded with lethal action after a GOVERNANCE_SUSPENDED indicator was in their confirmed gaze field has a factual governance record of that decision.",
  },
];

/* ─── Model temporal validity ────────────────────────────────────────────────── */
const TEMPORAL_CASES = [
  { scenario: "18-month-old EO object detector — new vehicle variants", risk: "The model was trained before the adversary introduced a new vehicle variant used in the target area. The model has never seen this variant. Its classification is based on partial feature matching — potentially high confidence on a false positive.", vaac: "VAAC temporal validity field: training data cutoff 18 months ago, environmental envelope 'temperate/Central Europe'. The review board can assess whether the target area and vehicle variant were within the model's training distribution." },
  { scenario: "Thermal classifier — seasonal and geographic mismatch", risk: "A thermal cross-validator certified for summer operations is used in winter conditions. Emissivity patterns change significantly with temperature. The model's calibration assumes a certain ambient temperature range. In conditions outside that range, the model's confidence scores may be systematically misleading.", vaac: "AIGR receipt binds the model's declared environmental envelope (temperature range, humidity, geographic zone). If the current mission environmental conditions (from meteorological data bound in the AIGR context) fall outside the envelope, an ENVIRONMENT_MISMATCH flag is issued alongside BOUNDARY or OUT_OF_DISTRIBUTION." },
  { scenario: "Acoustic correlator — new propulsion technology", risk: "An acoustic ship classifier trained on diesel and gas turbine signatures encounters a vessel using electric propulsion. The model has no training examples for this propulsion type. It may match to the closest acoustic neighbor in its training set — a different vessel class entirely.", vaac: "AIGR receipt for acoustic correlator binds training data last update and declared propulsion technology coverage. ASR chain head links to the processed acoustic signal. Review authority can determine: 'the acoustic correlator had no training examples for electric propulsion vessels — this classification was outside its validated scope.'" },
];

export default function VrAiAccountability() {
  const [openGap, setOpenGap] = useState<number | null>(0);
  const [openState, setOpenState] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            VR AI ACCOUNTABILITY · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-inference-governance"     className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/vr-frame-anchor"             className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/precision-evidence-protocol" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD AI / JAIC / USD(R&E) / SOCOM / Army IVAS Program Office · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">VR AI Accountability Chain</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            AI Governance Extended From the Data Center Into the Operator's Headset — The Complete Chain From Raw Sensor Through AI Inference Through VR Display Through Operator Decision to Governance Attestation
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-VAAC-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#311 VAAC · PCM-CXCVIII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">TERMINAL: AIGR (GP-#310) · VFA (GP-#285) · OTR (GP-#286)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The last frontier of AI governance</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              AI governance frameworks are correct in their requirements. They are wrong in where they stop. NIST AI RMF, DoD AI Principles, and EU AI Act all terminate their effective reach at model deployment. What happens in the VR headset — which AI models are producing which overlays, what governance status they carry, how many simultaneous AI outputs the operator is processing, whether the models are still within their validated temporal and environmental envelope — is completely outside the governance record. <span className="text-foreground font-bold">The VR AI Accountability Chain (VAAC) is what governance looks like in the headset.</span> It does not change the models, the policies, or the frameworks. It makes them real at the moment of operator decision.
            </p>
          </div>
        </div>

        {/* Governance gaps in the VR context */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Four Governance Gaps That Only Exist in VR</div>
          <div className="space-y-1.5">
            {VR_GOVERNANCE_GAPS.map((g, i) => (
              <div key={g.gap} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenGap(openGap === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{g.gap}</div>
                  {openGap === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openGap === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.detail}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">VAAC closes it</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.vaac}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Complete chain */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — The Complete VAAC Chain — 12 Links From Sensor to Governance Package</div>
          <div className="space-y-0.5">
            {COMPLETE_CHAIN.map((r, i, arr) => (
              <div key={r.n} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0 ${r.status === "built" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>{r.n}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-0.5 ${r.status === "built" ? "border-emerald-500/40" : "border-amber-500/40"}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold text-foreground">{r.label}</span>
                    <span className="text-[8px] font-mono text-muted-foreground">{r.inv}</span>
                    <span className={`text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 ${r.status === "built" ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-400"}`}>{r.status}</span>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">{r.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* VR AI Governance Indicator */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Eye className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — The VR AI Governance Indicator (VAGI) — Real-Time Governance in the Headset</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">new invention</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The VR AI Governance Indicator (VAGI) is a persistent element in the operator's headset view showing the real-time governance status of all active AI overlay models. It is driven by the AIGR receipts flowing through the ROCR chain — not a separate system, but a governance-status rendering of the AIGR data already present in the chain. Four states:
          </p>
          <div className="space-y-1.5">
            {VAGI_STATES.map((s, i) => (
              <div key={s.state} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenState(openState === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
                >
                  <span className={`text-[9px] font-mono font-bold border rounded px-2 py-0.5 shrink-0 ${s.badge}`}>{s.state}</span>
                  <span className="text-[10px] font-mono text-muted-foreground flex-1 text-left">{s.condition.substring(0, 80)}…</span>
                  {openState === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openState === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Trigger condition</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.condition}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Headset display</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.display}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">Legal record</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.legal}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Temporal validity */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Model Temporal Validity — When Was the Model Last Current?</div>
          </div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">The recency problem</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              AI models have training data cutoffs. In dynamic threat environments, a model certified 18 months ago may encounter target classes that didn't exist when it was trained. This is not a model failure — it is a temporal scope issue. The model card documents the training cutoff. But at the moment of an inference event in an active mission, neither the operator nor any current governance system knows whether this specific inference event is within the model's temporal validity window. VAAC binds training data cutoff and declared environmental envelope to each AIGR receipt, making temporal validity a per-decision governance fact.
            </p>
          </div>
          <div className="space-y-1.5">
            {TEMPORAL_CASES.map(t => (
              <div key={t.scenario} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-foreground mb-2">{t.scenario}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Governance risk</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.risk}</p>
                  </div>
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">VAAC answer</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.vaac}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cognitive load */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Cognitive Load Attestation — How Many AI Outputs Was the Operator Processing?</div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Brain className="w-8 h-8 text-sky-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">The CLA field — a factual governance measurement</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  At each OTR decision event, VAAC adds a Cognitive Load Attestation field: the count of simultaneously active AI-generated ROCR overlay elements that were within the operator's confirmed gaze field in the 5 seconds before the decision. This is not a cognitive science claim — it is a factual count derived from ROCR (which overlays were active) and GAR (what was in the operator's gaze field). The count is: total AI overlay elements visible, count within gaze path, count with active GOVERNANCE_WARNING or higher status, and count with OUT_OF_DISTRIBUTION flag.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">What CLA enables</div>
                    <ul className="space-y-1">
                      {[
                        "Governance review board can identify decisions made with unusually high AI overlay counts",
                        "Program offices can establish mission-specific cognitive load thresholds as governance parameters",
                        "Patterns of high-CLA decisions correlate with mission profile — not operator error",
                        "LOAC review can distinguish: 'operator had 2 AI outputs in gaze' vs. 'operator had 9 simultaneous AI outputs in gaze' at decision time",
                      ].map((item, i) => (
                        <li key={i} className="flex gap-2 text-[9px] font-mono text-muted-foreground leading-relaxed">
                          <span className="text-sky-400/40 shrink-0">·</span><span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">Honest scope</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">CLA does not measure cognitive load in the psychophysiological sense — it measures the count of simultaneous AI outputs in the gaze field. Whether a specific count constitutes cognitive overload for a specific operator in a specific context is a human performance question that CLA does not answer. CLA provides the factual input; the governance review board applies the human performance framework.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Prior art boundary */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — Prior Art Boundary and Novel Construction</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Existing AI governance documentation", detail: "Model cards, system cards, datasheets for datasets — these document the model at rest. They do not produce per-inference receipts that are linked to the media evidence chain and bound in operator decision receipts." },
              { label: "Explainable AI (XAI) methods", detail: "LIME, SHAP, attention visualization — these produce explanations of model behavior. They are not chain-of-custody receipts. They cannot prove what explanation was available at a specific inference event, and they are not linked to the sensor data chain." },
              { label: "AI monitoring / MLOps telemetry", detail: "Production AI monitoring systems collect inference metrics (latency, throughput, confidence distributions). This telemetry is not tamper-evident, not linked to sensor chain heads, not bound in operator decision receipts." },
              { label: "VAAC novelty", detail: "The novel construction is: per-inference AIGR receipt chain bound to media chain heads (CRTA-E / TFC / ASR), flowing through ROCR overlay display into the VFA render frame, confirmed by GAR gaze attestation, bound with CLA cognitive load count in the OTR decision receipt, and sealed in a VAAC terminal governance package. No prior system links sensor, AI inference, display, gaze, and governance into a single tamper-evident receipt chain." },
            ].map(p => (
              <div key={p.label} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-foreground mb-2">{p.label}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Governance doesn't stop at deployment. VAAC takes it to the operator's eyepiece.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            VAAC is a software integration — it does not modify AI models, alter governance policies, or change the VR headset hardware. It instruments the inference-to-display pipeline to produce receipts that governance frameworks require but currently have no mechanism to collect. AIGR instruments the models. ROCR instruments the display. GAR instruments the gaze. VAAC seals the package. Full integration scope assessed per program.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request IVAS Governance Scope
            </a>
            <Link href="/ai-inference-governance"     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/vr-frame-anchor"              className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VFA →</Link>
            <Link href="/precision-evidence-protocol"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-VAAC-001 Rev A · 2026</div>
          <div>GP-#311 (VAAC): preparing stage — not yet filed. "IVAS" is a program of record of the United States Army — no affiliation implied. DoD AI Principles references the DoD Directive (2019, updated 2022). NIST AI RMF references NIST AI 100-1 (2023). EU AI Act references the adopted text (2024).</div>
          <div>CLA (Cognitive Load Attestation) is a factual count of AI-generated overlay elements in the operator's gaze field — it is not a psychophysiological measurement of cognitive load and does not purport to determine whether an operator was cognitively overloaded. The governance application of CLA data is a human performance determination made by the review authority, not by VAAC.</div>
          <div>VAGI (VR AI Governance Indicator) four-state model (GOVERNED/NOMINAL, GOVERNED/BOUNDARY, GOVERNANCE WARNING, GOVERNANCE SUSPENDED) reflects the current AIGR receipt status. The VAGI does not make independent governance determinations — it renders the AIGR receipts already present in the chain. The governance determination is made by the policy authority whose hash is bound in the AIGR receipt, not by the VAGI rendering layer.</div>
        </div>
      </div>
    </div>
  );
}
