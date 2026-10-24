/**
 * /nucleus-evidence-chain
 * FAM-LE — Legal Discovery & Evidence Chain
 * GP-#540–#543 · PCM-CCCCXXVII–CCCCXXX
 *
 * Cryptographic chain of custody for digital evidence through AI processing —
 * proving no documents were suppressed, altered, or omitted in e-discovery.
 */
import { useState } from "react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PATENT_540, PATENT_541, PATENT_542, PATENT_543 } from "@/lib/patent";
import { FolderSearch, FileStack, ShieldAlert, Archive, CheckCircle2, AlertTriangle, ExternalLink, ArrowRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

function StageBadge({ stage }: { stage: string }) {
  const cls = stage === "submitted" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" : "bg-muted/40 text-foreground/70 border-border";
  return <span className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded border tracking-wider uppercase ${cls}`}>{stage === "preparing" ? "PREPARING" : stage.toUpperCase()}</span>;
}

const DISCOVERY_GAPS = [
  { title: "Collection completeness", body: "AI ingests 1.2M documents from a custodian's email archive. After AI relevance review, 340K are marked responsive. Opposing counsel suspects suppression. There is no cryptographic proof that the 1.2M ingested equals the 1.2M collected — an AI could have silently dropped documents before the relevance pass.", flag: "COLLECTION_GAP" },
  { title: "Provenance chain breaks", body: "AI translates foreign-language documents before relevance review. The translated version is produced; the native file is not. Opposing counsel challenges the translation and requests the original. The firm cannot prove the translated version faithfully represents the native file without the native-file hash anchor.", flag: "PROVENANCE_BREAK" },
  { title: "Withholding basis gaps", body: "7,400 documents are withheld. The privilege log says 'attorney-client privilege' for all of them. A court orders in camera review. The AI review logs do not record which specific privilege basis applied to each document, when it was claimed, or which attorney authorized the withholding.", flag: "WITHHOLDING_BASIS" },
  { title: "Post-collection alteration", body: "After collection closes, an AI re-runs relevance classification with a different model version. 220 previously responsive documents are reclassified as non-responsive and withheld. There is no receipt showing the collection root changed — FRCP Rule 37(e) spoliation is undetectable.", flag: "POST_COLLECTION_ALTER" },
];

const INVENTIONS = [
  {
    id: "LEDC-CR", gp: "GP-#540", pcm: "PCM-CCCCXXVII", patent: PATENT_540,
    name: "Legal Evidence Discovery Chain",
    shortDesc: "Per-document chain of custody from ingestion through every AI processing event — classify, privilege-flag, redact, produce, withhold. Collection completeness is provable from the Merkle root.",
    icon: FolderSearch, accent: "rose" as const,
    claims: ["LEDC.1 — Per-document chain: each document's LEDC-CR seeded at ingestion; collection root is Merkle aggregate", "LEDC.2 — Processing event binding: every AI operation appends a LEDC node (classify / privilege-flag / redact / produce / withhold)", "LEDC.3 — Withholding receipt: withheld docs get LEDC_WITHHELD with basis; privilege / relevance / proportionality each separate code", "LEDC.4 — Collection completeness proof: LEDC root + document count proves collection not altered post-close"],
    standards: ["FRCP Rule 26(b)(1)", "EDRM", "EU eDiscovery framework"],
    problem: "AI ingests 1.2M documents. After review, 340K are marked responsive. Opposing counsel claims suppression. There is no cryptographic proof that the 1.2M ingested equals the 1.2M collected. LEDC-CR closes this with a Merkle root that cannot be altered without detection.",
    solution: "Every document gets a LEDC-CR at ingestion — not after relevance review, not after privilege screening, at the moment of collection. Every subsequent AI operation appends a signed node to that document's chain. The collection Merkle root is the immutable anchor; no document can be added or removed without breaking it.",
  },
  {
    id: "LEPR-CR", gp: "GP-#541", pcm: "PCM-CCCCXXVIII", patent: PATENT_541,
    name: "Legal Evidence Provenance Receipt",
    shortDesc: "Full provenance for every document: custodian chain, transformation history (OCR/translation/format conversion), and AI processing events — all anchored to the native-file hash.",
    icon: FileStack, accent: "rose" as const,
    claims: ["LEPR.1 — Custodian chain: each custodian who possessed the document before collection is a signed LEPR node", "LEPR.2 — Transformation history: OCR / translation / format conversion each append a LEPR node with input/output hashes", "LEPR.3 — AI processing provenance: which model and version processed this document; links to LAGR", "LEPR.4 — Native-file anchor: native bytes hash is the immutable root; all LEPR nodes derive from it"],
    standards: ["FRCP Rule 34", "FRE 901(b)(9)", "EU GDPR Art. 5(1)(f)"],
    problem: "AI translates a foreign-language document. The translated version is produced. Opposing counsel challenges the translation. The firm cannot prove the translation faithfully represents the original without the native-file hash. LEPR-CR anchors everything to the native bytes.",
    solution: "LEPR-CR starts with the native file's SHA-256 hash as the root. Every transformation — OCR, translation, format conversion, redaction — appends a LEPR node that binds the input bytes, the output bytes, the transformation algorithm, and the model that performed it. The produced version traces back to the original through an unbroken signed chain.",
  },
  {
    id: "LESC-CR", gp: "GP-#542", pcm: "PCM-CCCCXXIX", patent: PATENT_542,
    name: "Legal Evidence Suppression Guard",
    shortDesc: "Cryptographically proves no responsive documents were suppressed. Every document in the collection root must have a produce or withhold receipt — unaccounted documents generate LESC_SPOLIATION_INDICATOR.",
    icon: ShieldAlert, accent: "rose" as const,
    claims: ["LESC.1 — Collection root binding: Merkle root of all ingested documents at collection close; immutable", "LESC.2 — Accounting completeness: every document must have LEDC node (produced / withheld / clawed back) or LESC_UNACCOUNTED", "LESC.3 — Basis validity check: withheld doc with no valid LEDC_WITHHELD basis → LESC_BASIS_MISSING", "LESC.4 — Spoliation indicator: LESC_UNACCOUNTED documents → signed LESC_SPOLIATION_INDICATOR for litigation hold"],
    standards: ["FRCP Rule 37(e)", "FRE 1006", "ABA Model Rule 3.4(a)"],
    problem: "After collection closes, an AI re-runs relevance review with a different model. 220 documents flip from responsive to non-responsive and are withheld. There is no record that the collection changed — FRCP Rule 37(e) spoliation is invisible. LESC-CR makes it detectable.",
    solution: "The LESC-CR guard runs against the immutable collection root: every document in the root must account for itself (produced, withheld with basis, or clawed back). Any document in the root without a valid LEDC accounting node generates LESC_UNACCOUNTED — a signed spoliation indicator that counsel must address before production closes.",
  },
  {
    id: "LESD-CR", gp: "GP-#543", pcm: "PCM-CCCCXXX", patent: PATENT_543,
    name: "Legal Evidence Sovereignty Declaration",
    shortDesc: "Annual seal of all discovery chains for an engagement or practice group. LEDC + LEPR + LESC aggregate into one sovereignty receipt satisfying FRCP, EDRM, and ISO 27001 reporting.",
    icon: Archive, accent: "rose" as const,
    claims: ["LESD.1 — LEDC + LEPR + LESC aggregation into annual evidence sovereignty seal", "LESD.2 — Matter-level rollup: per-matter evidence chain into firm-level LESD-CR", "LESD.3 — LONG-CR archival path: multi-year chain continuity for post-engagement discovery requests", "LESD.4 — FRCP + EDRM regulatory mapping: collection, review, production stages each mapped to governing rules"],
    standards: ["FRCP Rules 26, 34, 37", "EDRM framework", "ISO 27001 §A.12.3"],
    problem: "A firm faces a post-engagement sanctions motion over discovery conduct from 18 months ago. They cannot produce cryptographic proof that collection was complete, that every withheld document had a valid basis, or that no post-collection alteration occurred. A narrative report is not sufficient.",
    solution: "LESD-CR is a multi-year archival seal: all LEDC collection roots, all LEPR provenance records, and all LESC suppression guard results for the declaration period aggregate into a single sovereignty receipt through the LONG-CR archival path. 18 months later, the proof is still there.",
  },
];

export default function NucleusEvidenceChain() {
  const [openGap, setOpenGap] = useState<number | null>(null);
  const [modalInv, setModalInv] = useState<typeof INVENTIONS[0] | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      <div className="relative z-10 border-b border-border bg-card/60 px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg">
              <FolderSearch className="w-7 h-7 text-rose-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 tracking-widest">FAM-LE</span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/80 tracking-wider border border-border">GP-#540–#543 · PCM-CCCCXXVII–CCCCXXX</span>
                <span className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/40 text-foreground/60 border border-border">GUARDIAN POSSE IP</span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">Legal Discovery & Evidence Chain</h1>
              <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
                Chain of custody for every document through AI-assisted e-discovery. Every ingestion,
                classification, privilege review, and production decision is cryptographically provable.
                Suppression, spoliation, and provenance failure become detectable — not alleged.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                <a href={`${BASE}nucleus-privilege-preservation`} className="inline-flex items-center gap-1.5 text-xs font-mono text-rose-400 hover:text-rose-300 transition-colors"><ExternalLink className="w-3 h-3" /> Privilege Preservation (FAM-LP)</a>
                <a href={`${BASE}nucleus-legal-execution`} className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"><ExternalLink className="w-3 h-3" /> Execution Chain (FAM-LX)</a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-10 pb-24 space-y-12">

        <ScrollReveal>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />The Discovery Gap
          </div>
          <h2 className="text-2xl font-bold mb-2">AI reviews millions of documents. No chain of custody exists for any of them.</h2>
          <p className="text-muted-foreground max-w-3xl mb-6 leading-relaxed">Technology-assisted review (TAR) processes millions of documents. Privilege screening withholds thousands. Redaction transforms others. At every step, AI makes decisions that affect discovery obligations. None of those decisions have a tamper-evident record. FRCP Rule 37(e) spoliation is invisible without one.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DISCOVERY_GAPS.map((g, i) => (
              <button key={i} onClick={() => setOpenGap(openGap === i ? null : i)}
                className="text-left border border-border/60 rounded-lg p-4 hover:border-rose-500/30 hover:bg-rose-500/5 transition-all group">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 tracking-widest mb-2 inline-block">{g.flag}</span>
                    <div className="text-sm font-semibold text-foreground">{g.title}</div>
                  </div>
                  <span className="text-muted-foreground text-xs shrink-0 mt-0.5">{openGap === i ? "▲" : "▼"}</span>
                </div>
                {openGap === i && <p className="mt-3 text-xs text-muted-foreground leading-relaxed border-t border-border/40 pt-3">{g.body}</p>}
              </button>
            ))}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />Four Novel Inventions
          </div>
          <h2 className="text-2xl font-bold mb-6">FAM-LE Patent Portfolio</h2>
        </ScrollReveal>

        <div className="space-y-4">
          {INVENTIONS.map((inv, i) => {
            const Icon = inv.icon;
            return (
              <ScrollReveal key={inv.id} delay={i * 70} from="up">
                <button onClick={() => setModalInv(inv)} className="w-full text-left border border-rose-500/40 hover:border-rose-500/60 bg-rose-500/5 rounded-xl p-5 transition-all cursor-pointer group">
                  <div className="flex items-start gap-4">
                    <div className="p-2 rounded-lg border border-rose-500/40 bg-rose-500/5 shrink-0"><Icon className="w-5 h-5 text-rose-400" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[13px] font-mono font-bold tracking-wider text-foreground/70">{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp} · {inv.pcm}</span>
                        <StageBadge stage={inv.patent.stage} />
                      </div>
                      <h3 className="text-base font-bold text-foreground mb-1">{inv.name}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">{inv.shortDesc}</p>
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {inv.standards.map(s => <span key={s} className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>
                </button>
              </ScrollReveal>
            );
          })}
        </div>

        <ScrollReveal delay={120}>
          <div className="border border-border/40 rounded-lg p-4 bg-muted/10 text-[13px] text-muted-foreground leading-relaxed">
            <span className="font-bold text-foreground">Guardian Posse IP Notice.</span>{" "}FAM-LE inventions GP-#540–#543 are in preparation for patent filing. All claims proprietary.
          </div>
        </ScrollReveal>
      </div>

      {modalInv && (
        <LandingModal open onClose={() => setModalInv(null)} title={modalInv.name} badge={`${modalInv.id} · ${modalInv.gp}`} accent="rose">
          <div className="space-y-5">
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-rose-400 mb-1">The Problem</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.problem}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-rose-300 mb-1">The Invention</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.solution}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">Patent Claims</div>
              <ul className="space-y-2">{modalInv.claims.map(c => <li key={c} className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />{c}</li>)}</ul>
            </div>
            <div className="flex flex-wrap gap-2">{modalInv.standards.map(s => <span key={s} className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>)}</div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground/60 pt-2 border-t border-border/30"><AlertTriangle className="w-3 h-3" />Guardian Posse IP — preparing for filing.</div>
          </div>
        </LandingModal>
      )}
    </div>
  );
}
