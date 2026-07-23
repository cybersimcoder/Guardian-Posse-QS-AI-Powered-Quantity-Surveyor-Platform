/**
 * /ai-mission-auth
 * AI Mission Authorization Receipt (AMAR) — GP-#312 · PCM-CXCIX
 *
 * The governance gap between policy and execution.
 * "An organizational policy authorizes this model" is not the same as
 * "A specific officer authorized this model for this sortie against this
 *  target class within these geographic bounds."
 * AMAR is the per-sortie signed authorization receipt that bridges them.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  FileCheck, ShieldCheck, MapPin, Users,
  ChevronDown, ChevronUp, AlertTriangle, Lock, Globe
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The authorization gap ─────────────────────────────────────────────────── */
const AUTH_GAP_LEVELS = [
  {
    level: "Level 1 — Organizational Policy",
    current: "DoD, command, or agency policy authorizes a category of AI models for a category of uses. Example: 'AI object detection models certified under DoD AI Program Office process are authorized for ISR missions.'",
    gap: "Policy is organization-wide and durable. It says nothing about which officer authorized which model version for which specific mission against which specific target class within which specific geographic box. Policy authorization is the ceiling — it is not the floor.",
    amar: "AMAR references the governing policy hash as its authorization root — but then adds the mission-specific layer that policy cannot provide.",
  },
  {
    level: "Level 2 — Capability Certification",
    current: "A specific AI model version is certified under the governing process — tested, bias-assessed, envelope-validated. The model card and certification document are the governance artifact.",
    gap: "Certification says the model is authorized to exist in the operational inventory. It does not say it was authorized for yesterday's sortie over the northern corridor against vehicle-class targets at 03:00 local. The certification is a standing authorization, not a sortie authorization.",
    amar: "AMAR binds the certification hash (from the AIGR model provenance record) as a prerequisite — the model must be certified — then layers the sortie-specific authorization on top.",
  },
  {
    level: "Level 3 — Mission Brief",
    current: "The pre-mission brief includes a list of AI capabilities authorized for the mission. The brief is attended by the mission crew and logged in the mission planning system.",
    gap: "The mission brief is a document or verbal instruction — not a tamper-evident receipt. When it is a document, it is not linked to the AIGR chain. When the mission deviates from the planned area or target class, no system detects that the AI authorization scope has been exceeded.",
    amar: "AMAR is the machine-readable, tamper-evident version of the mission AI brief. It is issued before sortie departure, signed by the authorizing officer's credential, and referenced in every AIGR receipt issued during the mission. Any inference outside the AMAR scope generates an OUT_OF_SCOPE flag.",
  },
  {
    level: "Level 4 — Real-Time Inference",
    current: "During the mission, AI models run inference. No system checks each inference event against the authorization scope declared in the mission brief. A model authorized for vehicle-class detection may be used against a human-class target with no governance flag.",
    gap: "This is the enforcement gap. Authorization exists on paper at levels 1–3. At level 4 — the inference event — no mechanism applies it.",
    amar: "AMAR scope is loaded into the AIGR agent at mission start. At each inference event, the AIGR agent checks the inference output class against the AMAR authorized target classes, the inferred geolocation against the AMAR geographic bounds, and the confidence score against the AMAR minimum confidence threshold. Out-of-scope events are flagged in the AIGR receipt — not suppressed, declared.",
  },
];

/* ─── AMAR fields ────────────────────────────────────────────────────────────── */
const AMAR_FIELDS = [
  { field: "amar_id", type: "UUID", note: "Unique per sortie — generated at authorization time" },
  { field: "mission_id", type: "string", note: "Links to the mission planning system's sortie identifier" },
  { field: "authorized_models[]", type: "array", note: "Each entry: model_id (weight hash), version_tag, certified_scope_hash, authorized_confidence_floor" },
  { field: "authorized_target_classes[]", type: "array", note: "Explicit list of STANAG 1241 / NATO target class codes authorized for AI-assisted detection on this sortie" },
  { field: "geographic_bounds", type: "GeoJSON polygon", note: "The area within which AI authorization applies — inferences outside this polygon are flagged OUT_OF_BOUNDS" },
  { field: "time_window", type: "UTC range", note: "Authorization valid from T_start to T_end — expired authorization generates TIME_EXPIRED flag in AIGR" },
  { field: "minimum_confidence_threshold", type: "float [0,1]", note: "Inferences below this threshold require explicit human confirmation before passing to downstream models" },
  { field: "authorizing_officer", type: "credential hash", note: "PKI credential hash of the officer who signed this AMAR — not name, credential hash" },
  { field: "authority_level", type: "enum", note: "COMPONENT / COMMAND / NATIONAL / COALITION — determines what override authority exists for mid-mission scope expansion" },
  { field: "coalition_parties[]", type: "array", note: "If coalition operation: list of nation codes whose AI systems are authorized to receive AMAR-bound inference outputs" },
  { field: "escalation_path", type: "credential hash[]", note: "Ordered list of authority credentials with standing to issue scope expansion during the mission (Emergency Authorization Extension)" },
  { field: "amar_signature", type: "P-256 / Ed25519", note: "Signature over all fields by authorizing_officer credential — any field modification breaks the AMAR receipt" },
];

/* ─── Scope enforcement ──────────────────────────────────────────────────────── */
const SCOPE_FLAGS = [
  {
    flag: "OUT_OF_SCOPE",
    trigger: "AI model produced a classification output for a target class not listed in authorized_target_classes[]",
    consequence: "AIGR receipt carries OUT_OF_SCOPE. VAGI indicator in headset changes to GOVERNANCE WARNING. Overlay element carries orange governance mark. The inference output is delivered to the operator — it is not suppressed — but its governance status is declared.",
    legal: "OTR at decision time binds the OUT_OF_SCOPE flag. Any decision made on an AI classification that was outside the mission authorization scope is on record — the operator made the decision with a visible governance warning, and the scope deviation is documented.",
  },
  {
    flag: "OUT_OF_BOUNDS",
    trigger: "Inferred geolocation of the target falls outside the geographic_bounds polygon declared in the AMAR",
    consequence: "AIGR receipt carries OUT_OF_BOUNDS. This is a significant flag — the AI was applied to a target in a geographic area not covered by the mission authorization. VAGI: GOVERNANCE WARNING. For autonomous AI systems (not human-in-the-loop), OUT_OF_BOUNDS is a hard stop in the inference chain.",
    legal: "The geographic authorization boundary is on record. OUT_OF_BOUNDS proves the AI inference was applied outside the authorized area. The distance from the boundary and the confidence of the geolocation estimate are both bound in the AIGR receipt.",
  },
  {
    flag: "TIME_EXPIRED",
    trigger: "AMAR time_window has elapsed — T_end has passed. A new inference attempt is made after expiration.",
    consequence: "Post-expiration AIGR receipts carry TIME_EXPIRED. If a mission extends beyond the planned time window, the operator (or mission commander) must issue an Emergency Authorization Extension (from the escalation_path) to restore NOMINAL governance status.",
    legal: "TIME_EXPIRED proves the AI authorization had lapsed at inference time. The governance record shows whether an Emergency Authorization Extension was issued before or after the inference event.",
  },
  {
    flag: "CONFIDENCE_BELOW_FLOOR",
    trigger: "Model output confidence is below the minimum_confidence_threshold declared in the AMAR",
    consequence: "AIGR receipt carries CONFIDENCE_BELOW_FLOOR. The inference is delivered to the operator with a 'LOW CONFIDENCE — HUMAN CONFIRMATION REQUIRED' indicator in the ROCR overlay. The overlay is not passed to downstream AI models until a human confirmation receipt is issued.",
    legal: "The AMAR declared that inferences below this confidence level require human confirmation. The AIGR and ROCR chain proves whether human confirmation was received before the inference was acted upon.",
  },
  {
    flag: "SCOPE_EXPANSION_REQUIRED",
    trigger: "Operational situation has evolved — commander determines AI assistance is needed for a target class or geographic area not covered by the current AMAR",
    consequence: "Commander requests an Emergency Authorization Extension from the escalation_path. The EAE is a new AMAR receipt (shorter validity, restricted scope) issued by an officer in the escalation_path. The AIGR chain resumes NOMINAL governance for the expanded scope after EAE issuance.",
    legal: "The EAE is a tamper-evident receipt binding: the expanding officer's credential, the expanded scope, the time of issuance, and the mission context at issuance. A scope expansion that preceded an EAE issuance is visible in the timeline.",
  },
];

/* ─── Coalition operations ─────────────────────────────────────────────────── */
const COALITION_CASES = [
  {
    scenario: "Five Eyes intelligence sharing — AI-generated targeting data",
    gap: "AI-assisted ISR produces targeting data. Allied nations receive the data. The AI model that generated the data was certified under US governance framework — not under the receiving nation's AI governance framework. The receiving nation has no visibility into the model's certification status, training data scope, or bias assessment.",
    amar: "AMAR binds coalition_parties[]: the nations authorized to receive AMAR-bound inference outputs. Each receiving nation's AI governance framework hash can be included as a compatibility reference. The receiving nation's system can verify the AMAR signature and check the AIGR chain head — gaining visibility into the US model's governance status without requiring access to the model itself.",
  },
  {
    scenario: "NATO joint operation — different nations' AI systems, same battlespace",
    gap: "NATO allies deploy AI-assisted ISR and targeting systems in a shared battlespace. Each nation's AI system was authorized under its own national governance framework. When a US AI classification conflicts with a French AI classification of the same target, there is no governance chain to resolve which system's authorization took precedence.",
    amar: "AMAR carries authority_level: COALITION, and the coalition_parties[] list. When two AMAR-bound AI systems produce conflicting classifications of the same target, the AIGR chains from both systems can be compared: which had higher authorization level, which had a more current AMAR, which was operating within its geographic bounds. The resolution is based on governance metadata, not system precedence.",
  },
  {
    scenario: "Partner nation AI system — US SOF advising operation",
    gap: "A partner nation operates an AI-assisted ISR system during a US SOF-advised operation. The partner nation's AI system has not been certified under US DoD governance frameworks. US legal accountability for decisions assisted by the partner nation's AI is unclear.",
    amar: "US AMAR explicitly lists authorized_models[] — models not in this list cannot contribute to AMAR-bound inference chains for US personnel. If a partner nation's model provides data to a US-operated system, the AIGR chain records the origin as an EXTERNAL_UNVALIDATED input — the US system's AIGR receipt carries this flag, making the provenance of the input visible in any post-mission review.",
  },
];

function FlagBadge({ flag }: { flag: string }) {
  const color = flag === "OUT_OF_SCOPE" || flag === "OUT_OF_BOUNDS" ? "text-orange-400 border-orange-500/40"
    : flag === "TIME_EXPIRED" ? "text-red-400 border-red-500/40"
    : "text-amber-400 border-amber-500/40";
  return <span className={`text-[8px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 shrink-0 ${color}`}>{flag}</span>;
}

export default function AiMissionAuth() {
  const [openGap, setOpenGap] = useState<number | null>(0);
  const [openFlag, setOpenFlag] = useState<number | null>(null);
  const [openCoal, setOpenCoal] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AI MISSION AUTHORIZATION · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-inference-governance"    className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/vr-ai-accountability"       className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VAAC →</Link>
            <Link href="/ai-governance-continuity"   className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AGCR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USD(R&E) / JAIC / SOCOM / JAG / NATO AI Governance · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">AI Mission Authorization Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Policy Authorizes a Category. A Specific Officer Authorizes a Specific Mission. No Current Chain Captures the Difference — AMAR Closes the Per-Sortie Authorization Gap
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-AMAR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#312 AMAR · PCM-CXCIX — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BUILDS ON: AIGR (GP-#310) · VAAC (GP-#311) · OTR (GP-#286)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The authorization gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              DoD AI governance has four authorization layers: organizational policy, model certification, mission brief, and real-time inference. The first three layers produce documents. The fourth layer — the inference event — has no mechanism to check the inference against the authorization declared in the first three layers. An AI model authorized for vehicle-class detection can be used against human-class targets with no governance flag. A model authorized for the northern corridor can be used in the southern valley. A mission that runs 40 minutes past the planned time window continues operating with an expired AI authorization. <span className="text-foreground font-bold">AMAR is the per-sortie signed authorization receipt that makes enforcement at the inference level possible.</span>
            </p>
          </div>
        </div>

        {/* The four authorization levels */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Four Authorization Levels — Where the Chain Breaks</div>
          <div className="space-y-1.5">
            {AUTH_GAP_LEVELS.map((l, i) => (
              <div key={l.level} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenGap(openGap === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{l.level}</div>
                  {openGap === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openGap === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div className="border-l-2 border-sky-500/40 pl-3">
                      <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Current state</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{l.current}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{l.gap}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">AMAR answer</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{l.amar}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* AMAR receipt fields */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — AMAR Receipt Structure (GP-#312 · PCM-CXCIX)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The AMAR is issued once per sortie by an authorized officer before departure. It is signed over all fields — any field modification breaks the signature. The AIGR agent loads the AMAR at mission start and references its hash in every AIGR receipt issued during the mission.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span>
              <span className="col-span-2">Type</span>
              <span className="col-span-6">Purpose</span>
            </div>
            {AMAR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.type}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Scope enforcement flags */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Scope Enforcement — Five Flags, Declared Not Suppressed</div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">The enforcement principle</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              AMAR scope enforcement is declarative, not suppressive. When an inference event falls outside the AMAR scope, the inference is not blocked — it is flagged. The operator receives the AI output with a visible governance status. The decision to act remains with the human operator. What changes is that the governance record now contains the flag. The post-mission review board can determine: did the operator receive a scope violation warning, and did they proceed anyway? That is a human accountability question. AMAR makes it a documented, answerable question.
            </p>
          </div>
          <div className="space-y-1.5">
            {SCOPE_FLAGS.map((f, i) => (
              <div key={f.flag} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenFlag(openFlag === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
                >
                  <FlagBadge flag={f.flag} />
                  <span className="text-[10px] font-mono text-muted-foreground flex-1 text-left truncate">{f.trigger.substring(0, 70)}…</span>
                  {openFlag === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openFlag === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Trigger</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{f.trigger}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Operational consequence</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{f.consequence}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">Legal record</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{f.legal}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Coalition operations */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Coalition Operations — Cross-Nation AI Authorization</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-sky-500/40 text-sky-400 px-1.5 py-0.5 rounded shrink-0">novel scope</span>
          </div>
          <div className="space-y-1.5">
            {COALITION_CASES.map((c, i) => (
              <div key={c.scenario} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenCoal(openCoal === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{c.scenario}</div>
                  {openCoal === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openCoal === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.gap}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">AMAR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.amar}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Authorization chain */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — The Authorization Chain — AMAR → AIGR → OTR</div>
          <div className="space-y-1.5">
            {[
              { step: "AMAR issuance", detail: "Authorizing officer signs AMAR over all fields using PKI credential. AMAR is published to the mission node and loaded into all AIGR agents for this sortie." },
              { step: "AIGR agent loads AMAR", detail: "At mission start, each AIGR agent loads the AMAR and verifies the signature. AMAR hash is stored in the AIGR agent's session context — it will be included in every AIGR receipt." },
              { step: "Inference event (NOMINAL)", detail: "Model produces classification within AMAR authorized_target_classes[], within geographic_bounds, within time_window, above minimum_confidence_threshold. AIGR receipt carries NOMINAL + AMAR hash. VAGI: GOVERNED·NOMINAL." },
              { step: "Inference event (scope flag)", detail: "Model produces classification outside AMAR scope. AIGR receipt carries the relevant flag (OUT_OF_SCOPE / OUT_OF_BOUNDS / TIME_EXPIRED / CONFIDENCE_BELOW_FLOOR) + AMAR hash + the specific scope parameter that was exceeded. VAGI: GOVERNANCE WARNING." },
              { step: "Operator decision — OTR", detail: "OTR binds the current AIGR chain head (including all scope flags from all active models) + the AMAR hash. The decision receipt proves: what authorization was in effect, whether any scope violations were flagged, and whether the operator proceeded with knowledge of those flags." },
              { step: "Post-mission governance review", detail: "Review board receives the AMAR + full AIGR chain + all OTRs. The authorization timeline is reconstructable: what was authorized, when scope was exceeded, what the operator was shown, what decisions were made. The AMAR is the root of the entire authorization tree." },
            ].map((s, i) => (
              <div key={s.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                <div>
                  <span className="text-[10px] font-mono font-bold text-foreground">{s.step}: </span>
                  <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Policy says AI is authorized for this mission. AMAR proves who authorized it, for what, within which bounds, until when.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            AMAR requires no changes to AI models or mission planning systems. It is issued as a structured JSON receipt signed by the authorizing officer's existing PKI credential, loaded into the AIGR agent before mission departure, and referenced in the AIGR chain throughout the mission. Integration scope is a software interface at the mission planning system — not a new hardware requirement.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Authorization Integration Scope
            </a>
            <Link href="/ai-inference-governance"   className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/ai-governance-continuity"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Governance Continuity →</Link>
            <Link href="/vr-ai-accountability"       className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VAAC →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-AMAR-001 Rev A · 2026</div>
          <div>GP-#312 (AMAR): preparing stage — not yet filed. STANAG 1241 target class codes referenced as an open NATO standard. PKI credential infrastructure referenced as the authorization binding mechanism — specific PKI implementation is command-dependent. Coalition operation authority (Five Eyes, NATO) is institutional, not operational — AMAR does not claim to resolve policy-level coalition AI governance questions, only to make the machine-readable version of the authorization available in the inference chain.</div>
          <div>AMAR scope enforcement is declarative: flagging does not suppress AI output delivery to the operator. The human operator retains decision authority. AMAR's legal contribution is that the flag is on record — not that the operator is blocked from acting on an out-of-scope inference.</div>
        </div>
      </div>
    </div>
  );
}
