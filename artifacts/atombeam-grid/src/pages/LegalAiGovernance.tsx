/**
 * /legal-ai-governance
 * Legal AI Governance Receipt (LAGR) — GP-#316 · PCM-CCIII
 *
 * verified-legal-ai runs a two-pass inference: Draft model + 4 verification
 * agents = 5 AI inference events per legal question. LCRA (Invention #07)
 * binds every citation to the corpus version at inference time. The Merkle
 * bundle (Invention #11) seals the run so outputs cannot be altered post-analysis.
 * What neither invention governs: who authorized these AI models for this legal
 * domain, what practice areas are within their authorized scope, and what
 * happens when a model update changes inference behavior mid-engagement.
 * LAGR closes that gap.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Scale, Shield, Layers, BookOpen } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Three legal AI governance gaps ────────────────────────────────────────── */
const LEGAL_GAPS = [
  {
    gap: "The unauthorized model problem — ABA Model Rules 5.1 and 5.3",
    detail: "A law firm's AI system runs Gemini 2.5 Flash (or any equivalent frontier model) for legal analysis. Who authorized that model? The firm's general counsel? IT? A paralegal who provisioned the API key? ABA Model Rules 5.1 and 5.3 require supervising attorneys to maintain supervisory responsibility over the work of non-lawyer assistants — and AI systems that generate legal analysis are non-lawyer assistants under this framework. LCRA (Invention #07) proves every citation was authentic at inference time. The Merkle bundle proves the output was not altered. Neither creates a record of the responsible attorney who authorized this model for this practice area under ABA 5.1/5.3.",
    lagr: "LAGR carries the attorney_credential: the responsible attorney's bar admission hash that authorizes this AI model for this engagement. This is the legal-domain equivalent of the AMAR authorizing officer credential. The LAGR is issued per engagement (not per run) — one attorney authorizes the AI for the matter, and every run within that matter references the LAGR. ABA 5.1/5.3 compliance is demonstrated by the presence of the attorney_credential in the LAGR chain, not by a post-hoc assertion that a supervising attorney 'reviewed' the output.",
  },
  {
    gap: "Practice area and jurisdiction scope enforcement — 'authorized to analyze' ≠ 'grounded on'",
    detail: "Legal AI is grounded on a firm's verified corpus — the documents the RAG system retrieves from. But grounding is not the same as authorization scope. A model grounded on a real estate transaction corpus can still produce analysis of securities regulation questions if asked — the RAG system retrieves the closest-match documents, even if securities law is not in the authorized practice area. An AI draft that analyzes a tax optimization structure when the firm's engagement is a residential purchase transaction is an out-of-scope inference. This is not a grounding failure — the RAG system did exactly what it was designed to do. It is an authorization scope failure. LCRA proves the citations exist in the corpus; it cannot detect that the entire analysis was outside the authorized practice area for this engagement.",
    lagr: "LAGR carries authorized_practice_areas[] and authorized_jurisdictions[] — the explicit authorization scope for this engagement. At inference time, the AI system's practice area classification is compared against the LAGR's authorized scope. An inference event that falls outside the authorized practice area generates LAGR scope_flag: PRACTICE_AREA_VIOLATION. This does not necessarily halt the analysis — the attorney may authorize an expansion of scope explicitly (generating a SCOPE_EXPANSION_APPROVED event in the LAGR chain). But the violation is on record. The responsible attorney cannot later claim they were unaware the AI analyzed an out-of-scope matter.",
  },
  {
    gap: "Model version continuity — AGCR covers mid-mission changes; legal AI has no equivalent",
    detail: "A law firm's AI system runs on Gemini 2.5 Flash version snapshot V1 for three months of an ongoing matter. Then the model provider updates to V2, which has different handling of conflicting authority, different confidence scoring for circuit split analysis, and different citation preference ordering. The LCRA chain for all runs before the update and all runs after the update is continuous and tamper-evident. But a citation classified as 'controlling authority' by V1 may be classified as 'persuasive authority' by V2. An adversary brief that exploits this reclassification is a real litigation risk. AGCR (GP-#313) addresses mid-mission model governance events for operational AI — it has no legal-domain adaptation. The legal AI chain has no mechanism to declare that a model version change constitutes a governance event requiring attorney review of affected analyses.",
    lagr: "LAGR carries model_id and version_hash for each inference event. When a model version change is detected (version_hash differs from the authorized model_id in the LAGR), the LAGR issues MODEL_VERSION_CHANGE — a governance event that requires the responsible attorney to review affected analyses before continued reliance. The review is not automatic — the attorney decides whether the version change is material to the specific analyses in the matter. But the event is on record, and the attorney cannot later claim the version change was undetected. The MODEL_VERSION_CHANGE event in LAGR is the legal-AI equivalent of AGCR MODEL_SUSPENDED in military operations — same governance structure, different authorization authority and scope enforcement.",
  },
];

/* ─── LAGR receipt fields ────────────────────────────────────────────────────── */
const LAGR_FIELDS = [
  { field: "lagr_id",                  category: "Identifier",    note: "Unique per legal engagement — one LAGR covers all AI inference runs within one matter" },
  { field: "run_receipt_hash",          category: "Reference",     note: "Hash of the verified-legal-ai Merkle bundle root for this inference run — links LAGR to the output integrity chain (Invention #11)" },
  { field: "attorney_credential",       category: "Authorization", note: "Responsible attorney's bar admission record hash — the authorization authority under ABA Model Rules 5.1/5.3" },
  { field: "authorized_practice_areas[]", category: "Scope",      note: "Practice areas explicitly authorized for AI assistance on this engagement: real estate / contract / employment / litigation / regulatory, etc." },
  { field: "authorized_jurisdictions[]",  category: "Scope",      note: "Governing jurisdictions within scope: state bars, federal circuits, international frameworks as applicable" },
  { field: "model_id",                  category: "Reference",     note: "The authorized inference model identity and version hash at engagement start — same construction as AIGR model_id" },
  { field: "confidence_floor",          category: "Threshold",     note: "Below this confidence score, output requires attorney review before reliance — maps to ABA Competence standard (Rule 1.1)" },
  { field: "scope_flags[]",             category: "Governance",    note: "PRACTICE_AREA_VIOLATION / JURISDICTION_OUT_OF_SCOPE / MODEL_VERSION_CHANGE / CONFIDENCE_BELOW_FLOOR / ABA_SUPERVISION_REQUIRED" },
  { field: "aba_supervision_record",    category: "Compliance",    note: "Log of attorney review events for flagged inferences: reviewer credential, review timestamp, disposition (APPROVED / REJECTED / SCOPE_EXPANDED)" },
  { field: "regulatory_refs[]",         category: "Compliance",    note: "ABA Model Rules 5.1/5.3, EU AI Act Article 14 (human oversight), state bar AI guidance in applicable jurisdictions" },
  { field: "lagr_signature",            category: "Integrity",     note: "Signed by the attorney_credential — the responsible attorney's authorization is on record in the chain, not as a post-hoc attestation" },
];

/* ─── The five-event inference chain ────────────────────────────────────────── */
const INFERENCE_CHAIN = [
  { step: "Pass 1: Draft model", role: "Generates the initial legal thesis and candidate citations. This is the 'naive' inference — no self-critique, no grounding constraint. The model's output here is entirely dependent on its training data distribution, not the verified corpus. LAGR monitors: model authorization, practice area scope, confidence score.", govGap: "Currently ungoverned at inference time. LCRA binds citations post-inference; the draft's authorization basis is not recorded." },
  { step: "Pass 2: Citation Verifier agent", role: "Confirms each citation exists in the verified corpus and supports the claimed proposition. Grounded via RAG. LAGR monitors: same model authorization as Draft (may differ if multi-model), corpus scope alignment.", govGap: "The Citation Verifier is a separate inference event from the Draft. If the Draft was authorized but the Verifier uses a different model version, the LAGR records a MODEL_VERSION_CHANGE flag on the Verifier's receipt." },
  { step: "Pass 2: Good-Law Citator agent", role: "Checks whether each cited authority is current — not overruled, vacated, or limited. LAGR monitors: currency check scope (which citator database was the model grounded on, is it within the authorized jurisdiction set).", govGap: "A citator run on an unauthorized jurisdiction (e.g., checking English common law authority for a California contract matter) generates JURISDICTION_OUT_OF_SCOPE on this agent's LAGR receipt." },
  { step: "Pass 2: Adversarial Reviewer agent", role: "Surfaces opposing arguments and unaddressed exceptions. LAGR monitors: adversarial analysis scope (is the model identifying opposing arguments within the authorized practice area, or ranging into adjacent unauthorized practice areas).", govGap: "Adversarial analysis frequently surfaces arguments from adjacent practice areas (contract → tort, employment → constitutional). The LAGR records whether each identified exception is within or outside the authorized scope." },
  { step: "Pass 2: Provenance & Confidence agent", role: "Scores the run's overall confidence and determines whether to abstain. This agent's output is the confidence_score that populates the LAGR confidence_floor check. LAGR monitors: whether the confidence_score meets the engagement's floor; if not, ABA_SUPERVISION_REQUIRED is flagged.", govGap: "Currently the confidence score exists in the run record but is not bound to the authorization chain. The LAGR binds the confidence score to the attorney's authorized floor — making the supervision obligation explicit and traceable." },
];

/* ─── Legal regulatory framework binding ─────────────────────────────────────── */
const LEGAL_FRAMEWORKS = [
  { framework: "ABA Model Rule 1.1 — Competence", lagr: "Confidence floor enforcement: below-threshold inferences generate ABA_SUPERVISION_REQUIRED. The attorney cannot claim competence review occurred without the LAGR record showing it." },
  { framework: "ABA Model Rules 5.1/5.3 — Supervisory Responsibility", lagr: "Attorney credential in LAGR is the 5.1/5.3 record: a responsible attorney authorized this AI for this engagement. Supervisory responsibility is not a general firm policy — it is a per-matter, per-model authorization." },
  { framework: "EU AI Act Article 6 — High-Risk AI Classification", lagr: "Legal AI systems assisting in legal proceedings may qualify as high-risk under Annex III. LAGR's regulatory_refs[] field includes EU AI Act classification alongside ABA rules — same governance chain applies to both." },
  { framework: "EU AI Act Article 14 — Human Oversight", lagr: "aba_supervision_record provides the human oversight evidence Article 14 requires: which human reviewed which AI output, when, and with what disposition. Not a generic 'human in the loop' assertion — per-inference oversight records." },
  { framework: "State Bar AI Guidance (emerging)", lagr: "California, New York, Florida, and other states have issued or are developing AI guidance for attorneys. LAGR's authorized_jurisdictions[] includes jurisdiction-specific guidance as a secondary regulatory reference alongside the core ABA rules." },
];

function GapCard({ g, open, toggle }: { g: typeof LEGAL_GAPS[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="text-[11px] font-mono font-bold text-foreground">{g.gap}</div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap today</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.detail}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">LAGR answer</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.lagr}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LegalAiGovernance() {
  const [openGap, setOpenGap] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            Legal AI Governance · Guardian Posse × Verified Legal AI
          </span>
          <div className="flex items-center gap-4">
            <a href="https://kojie.works/verified-legal-ai/" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Verified Legal AI ↗</a>
            <Link href="/ai-inference-governance" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/ai-mission-auth"          className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-governance-continuity" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AGCR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC × Verified Legal AI · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: Law Firms / Legal Technology Vendors / Bar Associations / Courts / EU AI Act Compliance · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Legal AI Governance Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Verified Legal AI Seals What the Models Output. LAGR Governs Who Authorized Them to Practice — Bridging ABA Model Rules 5.1/5.3, EU AI Act Article 14, and the AIGR Chain Model to Legal AI Inference
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-LAGR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#316 LAGR · PCM-CCIII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: Verified Legal AI (LCRA/Merkle) → AIGR (GP-#310) · ABA 5.1/5.3 · EU AI Act Art. 14</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The bridge this page closes</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Verified Legal AI (Invention #07 LCRA + Invention #11 Merkle bundle) proves <em>the output chain is authentic</em>: every citation was real at inference time, the output was not altered post-analysis, and a cross-run transparency chain links every run in order. What the chain does not govern: <span className="text-foreground font-bold">which attorney authorized these AI models for this matter, whether the inference was within the authorized practice area and jurisdiction, and whether the responsible attorney supervised below-threshold inferences as ABA Rule 1.1 requires.</span> LAGR is the attorney authorization layer that makes the verified-legal-ai chain complete.
            </p>
          </div>
        </div>

        {/* Three legal AI governance gaps */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Three Legal AI Governance Gaps That the Output Chain Cannot See</div>
          <div className="space-y-1.5">
            {LEGAL_GAPS.map((g, i) => (
              <GapCard key={g.gap} g={g} open={openGap === i} toggle={() => setOpenGap(openGap === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* The five-event inference chain */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Scale className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§2 — Five Inference Events Per Legal Question — Five LAGR Receipt Opportunities</div>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">Verified Legal AI's two-pass architecture means every legal question generates five distinct AI inference events. Each event has different authorization requirements, different scope constraints, and different ABA supervision obligations. LAGR issues a governance sub-receipt for each event and binds all five into the engagement-level receipt.</p>
          <div className="space-y-1.5">
            {INFERENCE_CHAIN.map((c, i) => (
              <div key={c.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-7 shrink-0 mt-0.5">
                  <div className="w-6 h-6 rounded-full bg-muted/30 flex items-center justify-center text-[9px] font-mono font-bold text-muted-foreground">{i + 1}</div>
                  {i < INFERENCE_CHAIN.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <div className="text-[10px] font-mono font-bold text-foreground">{c.step}</div>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed mb-2">{c.role}</p>
                  <div className="border-l-2 border-red-500/50 pl-2">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400/80 mb-0.5">Governance gap today</div>
                    <p className="text-[8px] font-mono text-muted-foreground/70 leading-relaxed">{c.govGap}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* LAGR receipt structure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — LAGR Receipt Structure (GP-#316 · PCM-CCIII)</div>
          <IPNotice context="LAGR receipt field architecture" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The LAGR is issued per engagement (matter-level authorization), with per-run sub-receipts for each inference event. The engagement LAGR establishes the authorization scope; per-run receipts record scope compliance and flag violations. The attorney credential signature makes the ABA supervisory obligation traceable at inference time, not post-hoc.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {LAGR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.category}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Legal regulatory framework binding */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <BookOpen className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Legal Regulatory Framework Binding — One LAGR Chain, Five Frameworks</div>
          </div>
          <div className="space-y-1.5">
            {LEGAL_FRAMEWORKS.map((f, i) => (
              <div key={f.framework} className="border border-border/40 rounded p-3 flex gap-4">
                <div className="text-[10px] font-mono font-bold text-sky-400 shrink-0 w-64 leading-tight">{f.framework}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{f.lagr}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Cross-platform chain connection */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Cross-Platform Chain — How LAGR Connects Verified Legal AI to the AIGR Stack</div>
          <div className="space-y-1.5">
            {[
              { layer: "Verified Legal AI — LCRA (Invention #07)", role: "Binds every citation to the corpus version and document hash at inference time. Proves the citation was authentic when generated. This is the input integrity layer — what documents the AI was grounded on is provable." },
              { layer: "Verified Legal AI — Merkle Bundle (Invention #11)", role: "Seals the run's output: six per-run leaves committed in a Merkle tree. Supports selective disclosure. Proves the output was not altered after generation. This is the output integrity layer." },
              { layer: "Verified Legal AI — Cross-Run Transparency Chain", role: "Every run's bundle root is chained to the previous run, creating a tamper-evident history of all verifications. Proves the sequence of runs is complete and unmodified." },
              { layer: "AIGR (GP-#310) — per-inference governance", role: "The base AI governance receipt. Model identity, policy binding, confidence score, anomaly flags. The LAGR's sub-receipts are built on AIGR's construction — each of the five legal inference events generates an AIGR-equivalent receipt, specialized for the legal domain." },
              { layer: "LAGR (GP-#316 · PCM-CCIII) — legal authorization layer", role: "Sits above AIGR for legal AI. Adds: attorney credential authorization (ABA 5.1/5.3), practice area and jurisdiction scope enforcement, model version continuity governance, per-event ABA supervision records. The LAGR binds all five AIGR sub-receipts and the Verified Legal AI chain receipts into one complete legal governance package." },
            ].map((c, i, arr) => (
              <div key={c.layer} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-6 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-mono font-bold ${i === arr.length - 1 ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[10px] font-mono font-bold mb-1 ${i === arr.length - 1 ? 'text-primary' : 'text-foreground'}`}>{c.layer}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Verified Legal AI proves the output is authentic. LAGR proves the attorney authorized the AI that generated it.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            LAGR integrates with Verified Legal AI at the run level — each inference event in the two-pass pipeline generates a LAGR sub-receipt alongside the existing LCRA and Merkle seals. The attorney authorization is captured once at engagement start; per-run receipts record scope compliance automatically. Integration scope is a software interface between Verified Legal AI's inference pipeline and the LAGR issuance agent — no changes to the LCRA or Merkle bundle constructions are required.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Legal AI Governance Integration Scope
            </a>
            <a href="https://kojie.works/verified-legal-ai/" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Verified Legal AI ↗</a>
            <Link href="/ai-inference-governance"    className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/ai-mission-auth"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/nuclear-ai-governance"       className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Nuclear AI Governance →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC × Verified Legal AI · GP-LAGR-001 Rev A · 2026</div>
          <div>GP-#316 (LAGR): preparing stage — not yet filed. ABA Model Rules 5.1/5.3 cited as the professional responsibility framework within which legal AI operates — LAGR does not provide legal advice on ABA compliance, it provides a technical governance chain mechanism applicable within that framework. "Verified Legal AI" (LCRA/Invention #07, Merkle Bundle/Invention #11, cross-run transparency chain) is a separately patented system — LAGR is an additional governance layer that sits above it and references its chain outputs. LAGR does not modify or replace the LCRA or Merkle bundle constructions. PCM-CCIII = PCM Roman numeral 203.</div>
        </div>
      </div>
    </div>
  );
}
