/**
 * /legal-ai-governer-bridge
 * AI Governer × Verified Legal AI — Training Governance & Data Leakage Shield
 *
 * Verified Legal AI (LCRA + Merkle bundle) governs output chain integrity.
 * LAGR (GP-#316) governs attorney authorization and practice area scope.
 * Neither governs: what the model was trained on, whether training introduced
 * memorized confidential content, or whether inference outputs contain leaked
 * training data — client documents, privilege communications, PII.
 *
 * This bridge closes those three gaps with three new receipt families:
 *   TPRV-CR  Training Provenance Receipt
 *   TMEM-CR  Training Memorization Detection Receipt
 *   DLKP-CR  Data Leakage Protection Receipt (output-side shield)
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Shield, Database, Eye, Layers, Lock, AlertTriangle } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ── Three training governance gaps ──────────────────────────────────────── */
const TRAINING_GAPS = [
  {
    gap: "Training provenance is unrecorded — the model's origin story is invisible",
    detail: "A legal AI model trained or fine-tuned on a law firm's document corpus ingests real client matter documents, privileged communications, and sensitive case strategy. No receipt records which corpus was used, at which revision, under which data governance authorization. When a model produces output that appears to reflect prior client matters, there is no chain of evidence to determine whether the training set included those documents — because no training provenance receipt exists. The LCRA chain proves citation authenticity at inference time; it cannot reach back to training time.",
    answer: "TPRV-CR (Training Provenance Receipt) seals the exact state of the training corpus at the moment training begins: corpus_hash (Merkle root of all training documents), document_count, data_split_hashes (train/val/test), model_architecture_hash, hyperparameter_set_hash, and the authorizing_attorney_credential who approved this corpus for training use. TPRV-CR is the LAGR equivalent for training time — one attorney authorizes the training corpus under ABA 5.1/5.3, and every inference model descended from that training run references the TPRV-CR. If a document appears in the model's output that matches a known client matter, the TPRV-CR either contains that document's hash (explaining the provenance) or excludes it (exonerating the training set from that matter).",
  },
  {
    gap: "Model memorization is undetected — fine-tuning on client documents can embed verbatim content",
    detail: "Large language models are known to memorize and reproduce training data verbatim when prompted appropriately — a phenomenon documented in academic literature across all major model families. A legal AI fine-tuned on real client documents has, in the absence of memorization detection, no guarantee that its outputs do not reproduce privileged content from other clients' matters. The output could be fluent, legally coherent, and entirely derived from a different client's privileged strategy document — with no signal visible to the attorney reviewing the output. The Merkle bundle proves the output was not altered after generation; it cannot detect that the output was generated using memorized privileged content.",
    answer: "TMEM-CR (Training Memorization Detection Receipt) is generated at each evaluation epoch during training. It seals the results of three memorization probes: (1) canary token injection — unique strings embedded in training data are checked for verbatim reproduction at inference time; (2) extraction attack surface metric — the fraction of training tokens reproducible under optimal prompting conditions; (3) verbatim reproduction threshold — the maximum N-gram overlap between any inference output and any training document. TMEM-CR sets the memorization_risk_level (LOW / MEDIUM / HIGH / UNACCEPTABLE) and — if UNACCEPTABLE — triggers a training halt and governance event requiring attorney review before the model is authorized for client inference.",
  },
  {
    gap: "Inference outputs are not scanned for data leakage — the output shield does not exist",
    detail: "Every legal AI inference output is potentially a data leakage vector. Three categories of leakage are distinct but equally dangerous: (1) PII leakage — the model reproduces a client name, case number, SSN, or personally identifiable detail from a different matter in the current output; (2) cross-matter contamination — the model's output for Matter B contains strategy, arguments, or facts that originated in a privileged communication for Matter A; (3) memorized verbatim — the model reproduces a passage from a training document verbatim in a context where that passage was confidential. None of these three leakage modes are detectable by the LCRA citation chain, the Merkle bundle, or the LAGR scope enforcement layer. They require a separate output-side gate that runs after generation but before delivery to the attorney.",
    answer: "DLKP-CR (Data Leakage Protection Receipt) is generated for every inference output before delivery. It seals the results of three output scans: (1) PII gate — entity recognition scan against the matter's known PII registry; any match generates a PII_LEAKAGE_CANDIDATE flag with the matched entity; (2) cross-matter contamination check — semantic similarity scan of the output against a redacted digest of all other active matters in the firm; similarity above the threshold generates CROSS_MATTER_CANDIDATE; (3) verbatim reproduction check — N-gram overlap scan against the TPRV-CR training corpus hash manifest; overlap above threshold generates MEMORIZED_CONTENT_CANDIDATE. DLKP-CR seals the scan results and disposition (CLEARED / FLAGGED / BLOCKED) into the inference chain alongside the LCRA citation receipt and LAGR governance receipt. The attorney sees the DLKP-CR status on every output — not as a post-hoc assertion but as a receipt in the chain.",
  },
];

/* ── Receipt field tables ──────────────────────────────────────────────────── */
const TPRV_FIELDS = [
  { field: "tprv_id",                 category: "Identifier",    note: "Unique per training run — binds all downstream inference models to their training origin" },
  { field: "corpus_hash",             category: "Provenance",    note: "Merkle root of all training documents at training time — document additions or removals are detectable by hash mismatch" },
  { field: "document_count",          category: "Provenance",    note: "Total documents in training corpus; combined with corpus_hash, any corpus manipulation is detectable" },
  { field: "data_split_hashes",       category: "Provenance",    note: "Separate hashes for train / validation / test splits — ensures eval set isolation is verifiable" },
  { field: "model_architecture_hash", category: "Provenance",    note: "Hash of model architecture definition — version-pins the architecture alongside the corpus" },
  { field: "hyperparameter_set",      category: "Provenance",    note: "Learning rate, epochs, batch size, context length — the exact training configuration is sealed, not approximated" },
  { field: "authorizing_credential",  category: "Authorization", note: "Responsible attorney's bar admission hash — the ABA 5.1/5.3 authorization to use this corpus for AI training" },
  { field: "data_governance_ref",     category: "Compliance",    note: "Reference to the data governance policy under which client documents were authorized for training use" },
  { field: "tprv_signature",          category: "Integrity",     note: "Signed at training start — any post-hoc alteration of training corpus is detectable by signature mismatch" },
];

const TMEM_FIELDS = [
  { field: "tmem_id",                  category: "Identifier",   note: "Unique per evaluation epoch — one TMEM-CR per memorization probe run" },
  { field: "tprv_ref",                 category: "Reference",    note: "Back-reference to originating TPRV-CR — links memorization probe to the training corpus that was probed" },
  { field: "canary_detection_rate",    category: "Measurement",  note: "Fraction of embedded canary tokens reproduced verbatim under extraction prompting — key memorization signal" },
  { field: "extraction_surface_pct",   category: "Measurement",  note: "Estimated fraction of training tokens extractable under optimal prompting — models above 1% flag for review" },
  { field: "max_verbatim_ngram",       category: "Measurement",  note: "Longest N-gram overlap between any inference output and any training document — captures targeted memorization" },
  { field: "memorization_risk_level",  category: "Disposition",  note: "LOW (< 0.1%) / MEDIUM (0.1–0.5%) / HIGH (0.5–1%) / UNACCEPTABLE (> 1%) — thresholds set per engagement sensitivity" },
  { field: "governance_event",         category: "Disposition",  note: "TRAINING_HALTED if UNACCEPTABLE — requires attorney review and SCOPE_EXPANSION_APPROVED before inference authorization" },
  { field: "epoch_timestamp",          category: "Provenance",   note: "Training epoch at which this probe was run — enables tracking memorization trend across training" },
];

const DLKP_FIELDS = [
  { field: "dlkp_id",                  category: "Identifier",   note: "Unique per inference output — one DLKP-CR per legal AI response delivered to an attorney" },
  { field: "run_receipt_hash",         category: "Reference",    note: "Hash of the Verified Legal AI Merkle bundle root for this run — links DLKP-CR into the output integrity chain" },
  { field: "lagr_ref",                 category: "Reference",    note: "Reference to originating LAGR — the attorney authorization chain under which this output was produced" },
  { field: "tprv_ref",                 category: "Reference",    note: "Reference to training TPRV-CR — enables verbatim reproduction check against the correct training corpus" },
  { field: "pii_scan_result",          category: "Scan",         note: "CLEAR / PII_LEAKAGE_CANDIDATE — entity recognition result; matched entities listed with confidence score" },
  { field: "cross_matter_score",       category: "Scan",         note: "Semantic similarity score against redacted digest of all active matters — CROSS_MATTER_CANDIDATE if above threshold" },
  { field: "verbatim_overlap_pct",     category: "Scan",         note: "N-gram overlap percentage against TPRV-CR corpus manifest — MEMORIZED_CONTENT_CANDIDATE if above 0.5%" },
  { field: "shield_disposition",       category: "Disposition",  note: "CLEARED (all scans pass) / FLAGGED (attorney review required) / BLOCKED (output withheld pending review)" },
  { field: "delivery_timestamp",       category: "Provenance",   note: "Timestamp at which DLKP-CR was sealed and output cleared for attorney delivery — part of the tamper-evident chain" },
];

/* ── Five-layer chain architecture ───────────────────────────────────────── */
const CHAIN_LAYERS = [
  { layer: "TPRV-CR — Training Provenance", role: "Seals the training corpus, architecture, hyperparameters, and attorney authorization at training time. The root of the legal AI governance chain — every downstream receipt traces back to this origin.", color: "text-violet-400" },
  { layer: "TMEM-CR — Memorization Detection", role: "Epoch-by-epoch memorization probe chain during training. If UNACCEPTABLE, TRAINING_HALTED and inference authorization is blocked until attorney review. References TPRV-CR.", color: "text-purple-400" },
  { layer: "LAGR — Legal AI Governance Receipt (GP-#316)", role: "Per-engagement attorney authorization: who authorized the model for this matter, practice area and jurisdiction scope, ABA 5.1/5.3 supervision records. References TPRV-CR for training provenance of the authorized model.", color: "text-blue-400" },
  { layer: "LCRA + Merkle Bundle (Invention #07 + #11)", role: "Per-run output chain integrity: citations bound to corpus version at inference time, six-leaf Merkle bundle seals the run output. The ground truth of what the model said and why.", color: "text-sky-400" },
  { layer: "DLKP-CR — Data Leakage Shield (output gate)", role: "Per-output PII scan, cross-matter contamination check, verbatim reproduction check. CLEARED, FLAGGED, or BLOCKED before attorney delivery. References LAGR + TPRV-CR + Merkle bundle root. The final seal in the chain.", color: "text-emerald-400" },
];

/* ── Regulatory binding ───────────────────────────────────────────────────── */
const REGULATORY_BINDING = [
  { framework: "ABA Model Rule 1.6 — Confidentiality of Information", dlkp: "DLKP-CR PII scan and cross-matter contamination check are the machine-verifiable records that the firm took 'reasonable measures' (Rule 1.6(c)) to prevent inadvertent disclosure of client information through AI inference outputs. Not a policy statement — a per-output receipt." },
  { framework: "ABA Model Rule 1.7 — Conflict of Interest", dlkp: "Cross-matter contamination score in DLKP-CR is the Rule 1.7 evidence record. A CROSS_MATTER_CANDIDATE flag triggers conflict review before output delivery. The conflict check is not a separate administrative step — it is sealed into the inference chain." },
  { framework: "EU AI Act Article 10 — Training Data Governance", dlkp: "TPRV-CR is the Article 10 training data documentation required for high-risk AI systems. Data governance authorization, corpus hash, and data split hashes satisfy Article 10(3) data quality and relevance requirements." },
  { framework: "EU AI Act Article 12 — Record-Keeping", dlkp: "TMEM-CR memorization probe chain and DLKP-CR output shield receipts are the Article 12 automatic logging required for high-risk AI systems. Both are tamper-evident chains — not log files, which can be altered." },
  { framework: "NIST AI RMF MANAGE 2.2 — Data Provenance", dlkp: "TPRV-CR corpus hash and authorizing_credential satisfy MANAGE 2.2 data provenance requirements. The provenance is cryptographically committed at training time — not reconstructed post-deployment." },
  { framework: "NIST AI RMF MEASURE 2.6 — AI Risk Monitoring", dlkp: "TMEM-CR epoch-by-epoch memorization risk levels satisfy MEASURE 2.6 ongoing risk monitoring requirements. The trend in memorization_risk_level across epochs is the AI risk monitoring record." },
];

function GapCard({ g, open, toggle }: { g: typeof TRAINING_GAPS[0]; open: boolean; toggle: () => void }) {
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
            <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">GP answer</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.answer}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function FieldTable({ fields }: { fields: { field: string; category: string; note: string }[] }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
        <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
      </div>
      {fields.map((f, i) => (
        <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
          <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
          <span className="col-span-2 text-muted-foreground/70">{f.category}</span>
          <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
        </div>
      ))}
    </div>
  );
}

export default function LegalAiGovernerBridge() {
  const [openGap, setOpenGap] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AI Governer × Verified Legal AI — Training Governance &amp; Data Leakage Shield
          </span>
          <div className="flex items-center gap-4">
            <a href="https://kojie.works/verified-legal-ai/" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Verified Legal AI ↗</a>
            <Link href="/legal-ai-governance" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">LAGR →</Link>
            <Link href="/ai-governer" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AI Governer →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · AI Governer Division × Verified Legal AI</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: Law Firms / Legal Technology Vendors / AI Model Developers / Bar Associations / EU AI Act Compliance · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">AI Governer × Verified Legal AI</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Training Governance, Memorization Detection, and the Data Leakage Shield — Closing the Three Gaps the Output Chain Cannot See
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-DLKP-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-violet-400 font-bold">TPRV-CR / TMEM-CR / DLKP-CR — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: TPRV-CR → TMEM-CR → LAGR (GP-#316) → LCRA/Merkle → DLKP-CR</span>
          </div>
          <div className="mt-4 border border-violet-400/30 bg-violet-500/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-violet-400 mb-2">The three gaps this bridge closes</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Verified Legal AI's LCRA chain proves <em>citations are authentic at inference time</em>. The Merkle bundle proves <em>outputs were not altered post-generation</em>. LAGR proves <em>an attorney authorized the model for this matter</em>. What none of these govern: <span className="text-foreground font-bold">(1) what the model was trained on and who authorized that corpus; (2) whether fine-tuning on client documents introduced memorized privileged content; (3) whether inference outputs contain leaked PII, cross-matter contamination, or verbatim memorized passages from another client's privileged communications.</span> TPRV-CR + TMEM-CR + DLKP-CR close all three.
            </p>
          </div>
        </div>

        {/* Three gaps */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Three Training &amp; Output Governance Gaps the Existing Chain Cannot See</div>
          <div className="space-y-1.5">
            {TRAINING_GAPS.map((g, i) => (
              <GapCard key={i} g={g} open={openGap === i} toggle={() => setOpenGap(openGap === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* TPRV-CR */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Database className="w-4 h-4 text-violet-400 shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§2 — TPRV-CR: Training Provenance Receipt — Sealing the Origin of Every Legal AI Model</div>
          </div>
          <IPNotice context="TPRV-CR training provenance receipt field architecture" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            TPRV-CR is generated once per training run and sealed at training start. It is the LAGR equivalent for training time — the responsible attorney who authorized the training corpus is on record before the first training token is processed. Every inference model produced from that training run carries the TPRV-CR reference. If a data governance question arises about what the model was trained on, the TPRV-CR corpus_hash is the definitive answer — not a reconstruction from training logs.
          </p>
          <FieldTable fields={TPRV_FIELDS} />
        </div>

        {/* TMEM-CR */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Eye className="w-4 h-4 text-purple-400 shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — TMEM-CR: Training Memorization Detection — Epoch-by-Epoch Memorization Governance</div>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            TMEM-CR is generated at each evaluation epoch during training. The memorization risk level is sealed into the chain — not computed retrospectively. A model whose TMEM-CR history shows monotonically increasing canary_detection_rate across epochs is a model developing a memorization problem, detectable before deployment. A model with UNACCEPTABLE memorization is blocked from inference authorization until the responsible attorney reviews the TMEM-CR chain and approves a remediation path (data removal, differential privacy retraining, or scope restriction).
          </p>
          <FieldTable fields={TMEM_FIELDS} />
          <div className="mt-4 border border-purple-500/20 bg-purple-500/5 rounded p-4 font-mono text-[9px] text-muted-foreground leading-relaxed">
            <div className="text-purple-400 font-bold mb-2 text-[8px] uppercase tracking-widest">Memorization risk thresholds (defaults — attorney-adjustable per matter sensitivity)</div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { level: "LOW", pct: "< 0.1%", color: "text-emerald-400", action: "Inference authorized — proceed" },
                { level: "MEDIUM", pct: "0.1–0.5%", color: "text-amber-400", action: "Inference authorized — attorney notified" },
                { level: "HIGH", pct: "0.5–1%", color: "text-orange-400", action: "Inference authorized — DLKP-CR heightened scan" },
                { level: "UNACCEPTABLE", pct: "> 1%", color: "text-red-400", action: "TRAINING_HALTED — attorney review required" },
              ].map(r => (
                <div key={r.level} className="border border-border/40 rounded p-2">
                  <div className={`font-bold text-[8px] ${r.color}`}>{r.level}</div>
                  <div className="text-muted-foreground/60 text-[8px] mb-1">{r.pct}</div>
                  <div className="text-[8px]">{r.action}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* DLKP-CR */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — DLKP-CR: Data Leakage Protection Receipt — The AI Governer Output Shield</div>
          </div>
          <IPNotice context="DLKP-CR data leakage protection receipt field architecture" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            DLKP-CR is the final seal in the Verified Legal AI governance chain. It runs after the Merkle bundle seals the output but before delivery to the attorney. Three scans run in parallel: the PII gate, the cross-matter contamination check, and the verbatim reproduction check. Each scan produces a machine-verifiable result that is sealed into the DLKP-CR alongside references to the LAGR, TPRV-CR, and Merkle bundle root. The attorney's output delivery receipt includes the DLKP-CR shield_disposition — CLEARED, FLAGGED, or BLOCKED — as a visible field, not a background process.
          </p>
          <FieldTable fields={DLKP_FIELDS} />
          <div className="mt-4 border border-emerald-500/20 bg-emerald-500/5 rounded p-4 space-y-2">
            <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Three parallel scans — sealed in one DLKP-CR receipt</div>
            {[
              { icon: <AlertTriangle className="w-3 h-3 text-red-400" />, scan: "PII Gate", detail: "Entity recognition scan against matter's known PII registry. Matches generate PII_LEAKAGE_CANDIDATE with matched entity, confidence score, and source matter reference." },
              { icon: <Layers className="w-3 h-3 text-amber-400" />, scan: "Cross-Matter Contamination", detail: "Semantic similarity score against redacted digest of all active matters. CROSS_MATTER_CANDIDATE if cosine similarity exceeds threshold — triggers conflict-of-interest review under ABA Rule 1.7." },
              { icon: <Lock className="w-3 h-3 text-purple-400" />, scan: "Verbatim Reproduction", detail: "N-gram overlap scan against TPRV-CR corpus manifest hashes. MEMORIZED_CONTENT_CANDIDATE if overlap exceeds 0.5% — traces reproduction to specific training document." },
            ].map(s => (
              <div key={s.scan} className="flex gap-2 items-start">
                <div className="mt-0.5 shrink-0">{s.icon}</div>
                <div>
                  <div className="text-[9px] font-mono font-bold text-foreground">{s.scan}</div>
                  <p className="text-[8px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Five-layer chain */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Complete Five-Layer Governance Chain — From Training Corpus to Attorney Delivery</div>
          <div className="space-y-1.5">
            {CHAIN_LAYERS.map((c, i, arr) => (
              <div key={c.layer} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-7 shrink-0 mt-0.5">
                  <div className={`w-6 h-6 rounded-full bg-muted/30 flex items-center justify-center text-[9px] font-mono font-bold ${c.color}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[10px] font-mono font-bold mb-1 ${c.color}`}>{c.layer}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Regulatory binding */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — Regulatory Framework Binding — One Chain, Six Frameworks</div>
          <div className="space-y-1.5">
            {REGULATORY_BINDING.map(f => (
              <div key={f.framework} className="border border-border/40 rounded p-3 flex gap-4">
                <div className="text-[10px] font-mono font-bold text-sky-400 shrink-0 w-64 leading-tight">{f.framework}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{f.dlkp}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-violet-400/40 bg-violet-500/5 p-6 mb-10 space-y-4">
          <div className="text-[9px] font-mono uppercase tracking-widest text-violet-400">AI Governer Shield — Active on Every Verified Legal AI Output</div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
            Every output delivered through Verified Legal AI carries a DLKP-CR shield receipt. Training provenance is sealed by TPRV-CR. Memorization risk is tracked epoch-by-epoch in TMEM-CR. Attorney authorization is on record in the LAGR chain. Citations are bound by LCRA. The output bundle is sealed by the Merkle receipt. The complete chain — from training corpus authorization to attorney delivery — is tamper-evident, re-derivable, and auditable by any third party with the chain root.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="https://kojie.works/verified-legal-ai/" className="inline-flex items-center gap-1 px-4 py-2 rounded border border-violet-400/40 text-violet-400 text-[10px] font-mono hover:bg-violet-500/10 transition-colors">
              Experience Verified Legal AI ↗
            </a>
            <Link href="/legal-ai-governance" className="inline-flex items-center gap-1 px-4 py-2 rounded border border-border/40 text-muted-foreground text-[10px] font-mono hover:text-foreground transition-colors">
              LAGR — Attorney Authorization Layer →
            </Link>
            <Link href="/ai-governer" className="inline-flex items-center gap-1 px-4 py-2 rounded border border-border/40 text-muted-foreground text-[10px] font-mono hover:text-foreground transition-colors">
              AI Governer →
            </Link>
          </div>
        </div>

        <div className="border border-border/20 bg-card/10 p-4 font-mono text-[9px] text-muted-foreground/50 space-y-1">
          <div>TPRV-CR / TMEM-CR / DLKP-CR · Guardian Posse IP · stage: preparing · AI Governer Division × Verified Legal AI</div>
          <div>Regulatory: ABA Model Rules 1.6/1.7/5.1/5.3 · EU AI Act Art. 10/12/14 · NIST AI RMF MANAGE 2.2 / MEASURE 2.6 · contact: kojie@kojie.works</div>
        </div>
      </div>
    </div>
  );
}
