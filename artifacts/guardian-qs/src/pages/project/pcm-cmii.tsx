import { useState } from "react";
import { useRoute } from "wouter";
import { RegContextPanel } from "@/components/RegContextPanel";
import AIInsightPanel from "@/components/AIInsightPanel";
import {
  ShieldCheck, Layers, GitCommit, Hash, FileText, Lock,
  CheckCircle2, AlertTriangle, Sparkles, ChevronDown, ChevronRight,
  ArrowRightLeft, Network, Tag, Clock, Cpu, Activity, Scale,
  BarChart3, GitBranch, DatabaseZap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// ── PCM → CMII mapping ─────────────────────────────────────────────────────────
interface PcmEntry {
  id: string;
  name: string;
  patent: string;
  what: string;
  cmiiPrinciple: number;
  cmiiLabel: string;
  cmmc?: string;
  nist?: string;
  iso?: string;
  family: string;
  status: "active" | "proposal";
  icon: React.ElementType;
}

const PCM_ENTRIES: PcmEntry[] = [
  {
    id: "PCM-I",
    name: "Wear Oracle",
    patent: "US11232076B2",
    what: "Tracks per-pattern cell wear. Triggers clone/retrain when normalized wear exceeds θ_high. Provides tamper-evident health-state identity per CI.",
    cmiiPrinciple: 3,
    cmiiLabel: "CI Identification",
    cmmc: "CM.L2-3.4.1",
    nist: "CM-2",
    iso: "A.12.5.1",
    family: "Core",
    status: "active",
    icon: Activity,
  },
  {
    id: "PCM-IV",
    name: "PUF Key",
    patent: "US11422978B2",
    what: "Derives non-extractable, device-unique CRTA seeds from PCM die crystallization variance. Hardware identity for each CI — unforgeable anchor.",
    cmiiPrinciple: 3,
    cmiiLabel: "CI Identification",
    cmmc: "CM.L2-3.4.1",
    nist: "IA-3",
    iso: "A.9.4.2",
    family: "Core",
    status: "active",
    icon: Cpu,
  },
  {
    id: "PCM-VI",
    name: "Norm Binding",
    patent: "GP-#06",
    what: "Embeds Hamming weight of compressed sourceblocks into CRTA HMAC material. Closes cross-block replay gaps — every CI delivery is uniquely traceable.",
    cmiiPrinciple: 9,
    cmiiLabel: "Product Traceability at Delivery",
    cmmc: "CM.L2-3.4.2",
    nist: "AU-10",
    iso: "A.12.4.3",
    family: "Core",
    status: "active",
    icon: Hash,
  },
  {
    id: "PCM-XI",
    name: "PUF-Keyed Evolution",
    patent: "GP-#11",
    what: "Tags codebook evolution events with device-local PUF keys. Evolution = change event: non-repudiable, device-signed, auditable — Functional Configuration Audit evidence.",
    cmiiPrinciple: 6,
    cmiiLabel: "FCA — Verify Before Release",
    cmmc: "CM.L2-3.4.3",
    nist: "CM-3",
    iso: "A.12.1.2",
    family: "Composition",
    status: "active",
    icon: GitBranch,
  },
  {
    id: "PCM-XIII",
    name: "Adversarial NORM Drift Detection",
    patent: "GP-NP-30",
    what: "Detects ≥0.5 NORM unit/frame adversarial walks via rolling 20-frame OLS slope analysis. Baseline drift = detected before it corrupts downstream CIs.",
    cmiiPrinciple: 10,
    cmiiLabel: "Formal Baseline Documentation",
    cmmc: "CM.L2-3.4.2",
    nist: "CM-2(1)",
    iso: "A.12.4.1",
    family: "Core",
    status: "active",
    icon: AlertTriangle,
  },
  {
    id: "PCM-XIX",
    name: "Perceptual Quality Attestation (PQA)",
    patent: "GP-#39",
    what: "Binds PSNR + block-SSIM into CRTA tags. Provides cryptographic quality evidence required for FCA (functional verification) and PCA (physical verification) audits.",
    cmiiPrinciple: 7,
    cmiiLabel: "PCA — Verify As-Built",
    cmmc: "CM.L2-3.4.4",
    nist: "SA-12",
    iso: "A.14.2.5",
    family: "Multimedia",
    status: "active",
    icon: BarChart3,
  },
  {
    id: "PCM-XX",
    name: "Rate-Quality Attestation (RQA)",
    patent: "GP-#40",
    what: "Binds compressedBytes and compressionRatio into HMAC. As-built data rate is verified against the design specification — direct PCA evidence family G.",
    cmiiPrinciple: 7,
    cmiiLabel: "PCA — Verify As-Built",
    cmmc: "CM.L2-3.4.4",
    nist: "SI-7",
    iso: "A.14.2.8",
    family: "Multimedia",
    status: "active",
    icon: BarChart3,
  },
  {
    id: "PCM-XXI",
    name: "GOP Boundary Commitment (GBC)",
    patent: "GP-#41",
    what: "Makes I-frame SHA-256 the mandatory first Merkle leaf. Detects splice attacks between sequential change events — ECO before/after integrity.",
    cmiiPrinciple: 5,
    cmiiLabel: "ECO Documentation",
    cmmc: "CM.L2-3.4.3",
    nist: "CM-3(2)",
    iso: "A.12.1.2",
    family: "Multimedia",
    status: "active",
    icon: GitCommit,
  },
  {
    id: "PCM-XXII",
    name: "Transcoding Provenance Receipt (TPR)",
    patent: "GP-#42",
    what: "Chain-of-custody through format conversions. Any re-encoding of a CI document (format change = ECO-class event) carries a cryptographic receipt.",
    cmiiPrinciple: 9,
    cmiiLabel: "Product Traceability at Delivery",
    cmmc: "CM.L2-3.4.2",
    nist: "AU-10",
    iso: "A.12.4.3",
    family: "Multimedia",
    status: "active",
    icon: ArrowRightLeft,
  },
  {
    id: "PCM-XXIII",
    name: "Cross-Stream Temporal Binding (CSTB)",
    patent: "GP-#43",
    what: "Syncs multiple CRTA chain heads under a Merkle sync receipt with proved jitter bounds. Simultaneous multi-CI change impact — CMII Principle 8 at cryptographic grade.",
    cmiiPrinciple: 8,
    cmiiLabel: "Cross-CI Impact Assessment",
    cmmc: "CM.L2-3.4.5",
    nist: "CM-8(3)",
    iso: "A.12.1.2",
    family: "Multimedia",
    status: "active",
    icon: Network,
  },
];

// ── New invention proposals ─────────────────────────────────────────────────────
interface Invention {
  id: string;
  name: string;
  abbr: string;
  cmiiPrinciple: number;
  cmiiLabel: string;
  what: string;
  howItWorks: string;
  claim: string;
  bridgeTo: string[];
  patentStage: "preparing";
  evidenceFamily: string;
  icon: React.ElementType;
}

const PROPOSALS: Invention[] = [
  {
    id: "PCM-CMII-I",
    name: "Configuration Item Anchor",
    abbr: "CIA",
    cmiiPrinciple: 3,
    cmiiLabel: "CI Identification",
    what: "Enrolls each Configuration Item into a CRTA chain at the moment of first baseline establishment. Any subsequent modification breaks the chain tag — tamper-evidence is automatic.",
    howItWorks:
      "On CI creation: compute SHA-256 of CI content, bind with PUF key seed (via PCM-IV), issue first CRTA tag. Each revision extends the chain. Tag = HMAC-SHA256(prevTag ∥ revisionHash ∥ ciNumber ∥ timestamp). CIA.1 (claim): changing any CI byte changes revisionHash, breaks all downstream tags. CIA.2 (claim): PUF binding makes CI identity hardware-rooted, non-transferable.",
    claim:
      "CIA.1 — Integrity: changing any CI byte breaks all downstream CRTA tags. CIA.2 — Identity: PUF binding makes the CI anchor hardware-rooted and non-transferable to another device.",
    bridgeTo: ["CMMC CM.L2-3.4.1", "NIST SP 800-128 CM-2", "NIST 800-53 CM-8", "ISO 27001 A.8.1.1"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: Tag,
  },
  {
    id: "PCM-CMII-II",
    name: "Baseline Seal Receipt",
    abbr: "BSR",
    cmiiPrinciple: 10,
    cmiiLabel: "Formal Baseline Documentation",
    what: "At FCA/PCA audit time, crystallizes the entire configuration baseline as a Merkle root over all current CI chain-heads. Any post-seal deviation is cryptographically detectable. Builds on PCM-XXIII CSTB.",
    howItWorks:
      "Collect all active CI chain-head tags → sort by ciNumber → build SHA-256 Merkle tree → root becomes the BaselineSeal. BSR.1: changing any CI after sealing changes its chain-head → changes leaf → changes root → seal breaks. BSR.2: Merkle proof allows single-CI deviation detection without exposing other CIs. Seal stored in immutable ledger (VeriGate-anchored).",
    claim:
      "BSR.1 — Seal integrity: post-seal CI change is detectable via Merkle root mismatch. BSR.2 — Selective disclosure: Merkle proof reveals which CI deviated without exposing others.",
    bridgeTo: ["CMMC CM.L2-3.4.2", "NIST SP 800-128 CM-2(2)", "NIST 800-53 CM-9", "MIL-STD-973 §5.3"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: Layers,
  },
  {
    id: "PCM-CMII-III",
    name: "Engineering Change Provenance",
    abbr: "ECP",
    cmiiPrinciple: 5,
    cmiiLabel: "ECO Documentation",
    what: "Each Engineering Change Order / Engineering Change Notice gets a cryptographic before→after CRTA pair, bound to the approver's PUF key and a monotonic timestamp. The full change history is non-repudiable.",
    howItWorks:
      "On ECO initiation: tag = HMAC(prevCITag ∥ ecoId ∥ authorPUF ∥ timestamp). On ECO approval: tag₂ = HMAC(tag₁ ∥ newCITag ∥ approverPUF ∥ approvedAt). ECP.1: the ECO ID is bound into both tags — forging or reordering ECOs breaks the chain. ECP.2: approver PUF key ensures the approval is physically non-transferable. Maps to 21 CFR Part 11 electronic signature requirements.",
    claim:
      "ECP.1 — Order integrity: forging or reordering ECOs breaks the CRTA chain. ECP.2 — Approver non-repudiation: PUF-keyed approval is hardware-rooted and non-transferable.",
    bridgeTo: ["CMMC CM.L2-3.4.3", "NIST 800-53 CM-3", "21 CFR Part 11 §11.100", "ISO 27001 A.12.1.2", "EIA-649B §5.4"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: GitCommit,
  },
  {
    id: "PCM-CMII-IV",
    name: "Status Accounting Ledger Attestation",
    abbr: "SALA",
    cmiiPrinciple: 4,
    cmiiLabel: "Formal Documentation of Requirements",
    what: "A continuously growing, PCM-chained audit ledger of CI status events — creation, revision, ECO, baseline seal, disposition. Entries are NeurPac-compressed (AtomBeam) and their compression ratio is attested via RQA (PCM-XX). Ledger integrity is self-verifying.",
    howItWorks:
      "Each status event: ledgerTag_n = HMAC(ledgerTag_{n-1} ∥ eventType ∥ ciId ∥ actorPUF ∥ timestamp ∥ RQA_compressionRatio). SALA.1: ledger chain is append-only — inserting or deleting an entry breaks all subsequent tags. SALA.2: RQA binds the compression ratio — ledger cannot be silently expanded or deflated after compression. Offline-verifiable via standard HMAC-SHA256.",
    claim:
      "SALA.1 — Ledger append-only: inserting or deleting any entry breaks all subsequent CRTA tags. SALA.2 — Compression binding via RQA: ledger size cannot be silently altered post-compression.",
    bridgeTo: ["CMMC CM.L2-3.4.2", "NIST 800-53 AU-9", "NIST 800-53 AU-3", "ISO 27001 A.12.4.2", "10 CFR 50 App. B Criterion XVII"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: DatabaseZap,
  },
  {
    id: "PCM-CMII-V",
    name: "Multi-Baseline Consensus Gate",
    abbr: "MBCG",
    cmiiPrinciple: 8,
    cmiiLabel: "Cross-CI Impact Assessment",
    what: "When two or more baselines must remain internally consistent — e.g. software + hardware at FCA, or drawings + specs at PCA — a joint Merkle sync receipt commits all baseline seals under one root. Directly extends PCM-XXIII CSTB for multi-baseline use.",
    howItWorks:
      "Collect active baseline seal roots (BSR_A, BSR_B, …) → sort by baselineRef → build Merkle tree → SyncRoot = CRTA chain over all roots. MBCG.1: changing any one baseline's content changes its BSR root → changes its leaf → changes SyncRoot → consensus receipt breaks. MBCG.2: jitter bound (proved for CSTB): all baseline seals contributing to one SyncRoot are within Δt_max of each other — temporally co-present.",
    claim:
      "MBCG.1 — Consensus integrity: single-baseline change detected via SyncRoot mismatch. MBCG.2 — Temporal co-presence: all contributing baseline seals are within a proved jitter bound.",
    bridgeTo: ["CMMC CM.L2-3.4.5", "NIST 800-53 CM-8(3)", "DO-178C §6.3", "DO-254 §6.3", "MIL-STD-973 §5.5"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: Network,
  },
  {
    id: "PCM-CMII-VI",
    name: "Regulatory Mapping Receipt",
    abbr: "RMR",
    cmiiPrinciple: 1,
    cmiiLabel: "Traceability to Validated Need",
    what: "Each CRTA chain head carries an embedded, cryptographically bound citation bundle: CMII principle ID → CMMC control → NIST 800-53 control → ISO 27001 clause → posture rung. One receipt = verifiable cross-walk across all active frameworks simultaneously.",
    howItWorks:
      "citationBundle = {cmiiPrinciple, cmmcControl, nist80053, iso27001, postureRung}. Included in HMAC material: tag = HMAC(prevTag ∥ eventHash ∥ SHA256(citationBundle)). RMR.1: altering any citation in the bundle changes SHA256(citationBundle) → breaks the chain tag — no silent re-labeling. RMR.2: a verifier can replay the HMAC check with the published citation bundle and the public chain — zero additional trust required.",
    claim:
      "RMR.1 — Citation integrity: altering any regulatory citation breaks the CRTA chain tag. RMR.2 — Self-verifying posture: a third party can verify the regulatory citation without trusting the author.",
    bridgeTo: ["CMMC CM.L2-3.4.1", "NIST 800-53 SA-18", "NIST AI RMF GOVERN-1.2", "ISO 27001 A.18.1.1", "EU AI Act Art. 9"],
    patentStage: "preparing",
    evidenceFamily: "K (CI Integrity)",
    icon: Scale,
  },
];

// ── CMII principle table ────────────────────────────────────────────────────────
const CMII_PRINCIPLES = [
  { n: 1,  label: "Traceability to Validated Need",     cmmc: "CM.L2-3.4.1", nist: "SA-15", iso: "A.14.1.1" },
  { n: 2,  label: "Accountable Authority Approval",     cmmc: "CM.L2-3.4.3", nist: "CM-3",  iso: "A.12.1.2" },
  { n: 3,  label: "Unique CI Identification",            cmmc: "CM.L2-3.4.1", nist: "CM-8",  iso: "A.8.1.1"  },
  { n: 4,  label: "Formally Documented Requirements",   cmmc: "CM.L2-3.4.2", nist: "CM-6",  iso: "A.12.4.2" },
  { n: 5,  label: "Change Documentation (ECO)",         cmmc: "CM.L2-3.4.3", nist: "CM-3",  iso: "A.12.1.2" },
  { n: 6,  label: "FCA — Verify Before Release",        cmmc: "CM.L2-3.4.4", nist: "CM-5",  iso: "A.14.2.5" },
  { n: 7,  label: "PCA — Verify As-Built",              cmmc: "CM.L2-3.4.4", nist: "SI-7",  iso: "A.14.2.8" },
  { n: 8,  label: "Cross-CI Impact Assessment",         cmmc: "CM.L2-3.4.5", nist: "CM-8(3)","iso": "A.12.1.2" },
  { n: 9,  label: "Product Traceability at Delivery",   cmmc: "CM.L2-3.4.2", nist: "AU-10", iso: "A.12.4.3" },
  { n: 10, label: "Formal Baseline Documentation",      cmmc: "CM.L2-3.4.2", nist: "CM-2",  iso: "A.12.5.1" },
];

const FAMILY_COLORS: Record<string, string> = {
  "Core":       "border-sky-500/40 bg-sky-500/10 text-sky-300",
  "Composition":"border-violet-500/40 bg-violet-500/10 text-violet-300",
  "Multimedia": "border-amber-500/40 bg-amber-500/10 text-amber-300",
  "PCM-CMII":   "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
};

const PRINCIPLE_COLORS = ["sky","violet","emerald","amber","orange","rose","cyan","indigo","teal","yellow"] as const;

function PrincipleChip({ n }: { n: number }) {
  const colors = ["bg-sky-500/20 text-sky-300","bg-violet-500/20 text-violet-300","bg-emerald-500/20 text-emerald-300","bg-amber-500/20 text-amber-300","bg-orange-500/20 text-orange-300","bg-rose-500/20 text-rose-300","bg-cyan-500/20 text-cyan-300","bg-indigo-500/20 text-indigo-300","bg-teal-500/20 text-teal-300","bg-yellow-500/20 text-yellow-300"];
  const p = CMII_PRINCIPLES[n - 1];
  return (
    <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold", colors[n-1])}>
      P-{n}
    </span>
  );
}

function ExpandableCard({ entry }: { entry: PcmEntry }) {
  const [open, setOpen] = useState(false);
  const Icon = entry.icon;
  const p = CMII_PRINCIPLES[entry.cmiiPrinciple - 1];

  return (
    <div className={cn("rounded-lg border bg-card/40 transition-colors", open ? "border-primary/40" : "border-border/50 hover:border-border")}>
      <button
        className="w-full flex items-center gap-3 p-3 text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
            <span className="text-xs font-mono font-bold text-primary">{entry.id}</span>
            <span className="text-xs font-semibold text-foreground">{entry.name}</span>
            <Badge variant="outline" className={cn("text-[9px] py-0 border", FAMILY_COLORS[entry.family])}>{entry.family}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            <PrincipleChip n={entry.cmiiPrinciple} />
            <span className="text-muted-foreground/60">P-{entry.cmiiPrinciple}:</span>
            <span>{entry.cmiiLabel}</span>
          </div>
        </div>
        <div className="shrink-0 text-muted-foreground">
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground leading-relaxed">{entry.what}</p>
          <div className="flex flex-wrap gap-2">
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground">{entry.patent}</span>
            {entry.cmmc && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">CMMC {entry.cmmc}</span>}
            {entry.nist && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20">NIST {entry.nist}</span>}
            {entry.iso && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ISO {entry.iso}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function InventionCard({ inv }: { inv: Invention }) {
  const [open, setOpen] = useState(false);
  const Icon = inv.icon;
  const p = CMII_PRINCIPLES[inv.cmiiPrinciple - 1];

  return (
    <div className={cn("rounded-xl border transition-all", open ? "border-emerald-500/50 bg-emerald-500/5" : "border-border/60 bg-card/40 hover:border-border")}>
      <button className="w-full flex items-start gap-3 p-4 text-left" onClick={() => setOpen(o => !o)}>
        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
          <Icon className="w-5 h-5 text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold text-emerald-400">{inv.id}</span>
            <span className="text-sm font-bold text-foreground">{inv.name}</span>
            <span className="text-[10px] font-mono text-muted-foreground/60">({inv.abbr})</span>
            <Badge variant="outline" className="text-[9px] py-0 border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">preparing</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            <PrincipleChip n={inv.cmiiPrinciple} />
            <span>{inv.cmiiLabel}</span>
            <span className="text-muted-foreground/40">·</span>
            <span className="text-emerald-400/80">{inv.evidenceFamily}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">{inv.what}</p>
        </div>
        <div className="shrink-0 text-muted-foreground mt-1">
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-emerald-500/20 pt-4">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/80 mb-1">How It Works</div>
            <p className="text-xs text-muted-foreground leading-relaxed font-mono">{inv.howItWorks}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1">Formal Claims</div>
            <p className="text-xs text-foreground/80 leading-relaxed">{inv.claim}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">Regulatory Cross-Walk</div>
            <div className="flex flex-wrap gap-1.5">
              {inv.bridgeTo.map(b => (
                <span key={b} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{b}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Matrix view ────────────────────────────────────────────────────────────────
function MatrixRow({ p }: { p: typeof CMII_PRINCIPLES[0] }) {
  const active = PCM_ENTRIES.filter(e => e.cmiiPrinciple === p.n);
  const proposed = PROPOSALS.filter(e => e.cmiiPrinciple === p.n);

  return (
    <div className="rounded-lg border border-border/50 bg-card/30 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <PrincipleChip n={p.n} />
        <span className="text-xs font-semibold text-foreground">{p.label}</span>
        <div className="flex-1" />
        {active.length > 0 && (
          <span className="text-[10px] text-sky-300 font-mono">{active.length} active</span>
        )}
        {proposed.length > 0 && (
          <span className="text-[10px] text-emerald-400 font-mono">{proposed.length} proposed</span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
        <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">CMMC {p.cmmc}</span>
        <span className="px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20">NIST {p.nist}</span>
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ISO {p.iso}</span>
      </div>
      {(active.length > 0 || proposed.length > 0) && (
        <div className="flex flex-wrap gap-1 pt-1 border-t border-border/30">
          {active.map(e => (
            <span key={e.id} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">{e.id}</span>
          ))}
          {proposed.map(e => (
            <span key={e.id} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{e.id}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function PcmCmiiPage() {
  const [, params] = useRoute("/projects/:id/pcm-cmii");
  const projectId = params?.id;
  const [tab, setTab] = useState("matrix");

  const coveredPrinciples = new Set([
    ...PCM_ENTRIES.map(e => e.cmiiPrinciple),
    ...PROPOSALS.map(e => e.cmiiPrinciple),
  ]).size;

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
          <ShieldCheck className="w-3.5 h-3.5" />
          Guardian Posse™ · Configuration Management
        </div>
        <h1 className="text-2xl font-display font-black tracking-wide">
          PCM <span className="text-muted-foreground/40 font-light mx-2">↔</span>
          <span className="text-primary">CMII Bridge</span>
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Guardian Posse's PCM invention family mapped to the CMII ten-principle framework — with six
          new proposed inventions that close the remaining compliance gaps for cybersecurity posture,
          configuration integrity, and regulatory cross-walk.
        </p>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "PCM Active",      value: PCM_ENTRIES.length, color: "text-sky-400",     sub: "inventions mapped" },
          { label: "Proposed",         value: PROPOSALS.length,   color: "text-emerald-400", sub: "new inventions" },
          { label: "CMII Principles",  value: `${coveredPrinciples}/10`, color: "text-primary", sub: "covered" },
          { label: "Frameworks",       value: "4",                color: "text-amber-400",   sub: "CMMC · NIST · ISO · 21CFR" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-card/40 p-3">
            <div className={cn("text-2xl font-black font-display", s.color)}>{s.value}</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">{s.label}</div>
            <div className="text-[10px] text-muted-foreground">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* AI Insight */}
      {projectId && (
        <AIInsightPanel
          projectId={Number(projectId)}
          context="PCM to CMII bridge: map Guardian Posse PCM inventions (PCM-I through PCM-XXIII) to CMII ten-principle framework and six proposed new inventions (CIA, BSR, ECP, SALA, MBCG, RMR) for cybersecurity posture and compliance mapping."
          placeholder="Ask about PCM → CMII coverage, invention gaps, or regulatory mapping…"
        />
      )}

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid grid-cols-3 w-full max-w-lg">
          <TabsTrigger value="matrix">Regulatory Matrix</TabsTrigger>
          <TabsTrigger value="inventory">PCM Inventory</TabsTrigger>
          <TabsTrigger value="proposals">New Inventions</TabsTrigger>
        </TabsList>

        {/* ── Matrix tab ── */}
        <TabsContent value="matrix" className="space-y-4 mt-5">
          <div className="flex items-center gap-2 p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs text-muted-foreground">
            <Sparkles className="w-4 h-4 text-primary shrink-0" />
            Each CMII principle is mapped to its CMMC, NIST 800-53, and ISO 27001 equivalent.
            <span className="ml-auto flex gap-2">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">active</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">proposed</span>
            </span>
          </div>
          <div className="grid gap-2">
            {CMII_PRINCIPLES.map(p => <MatrixRow key={p.n} p={p} />)}
          </div>
        </TabsContent>

        {/* ── Inventory tab ── */}
        <TabsContent value="inventory" className="space-y-3 mt-5">
          <div className="text-xs text-muted-foreground mb-4">
            Active Guardian Posse PCM inventions — each carrying a formal CMII principle mapping and regulatory cross-walk.
          </div>
          {PCM_ENTRIES.map(e => <ExpandableCard key={e.id} entry={e} />)}
        </TabsContent>

        {/* ── Proposals tab ── */}
        <TabsContent value="proposals" className="space-y-4 mt-5">
          <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-xs text-muted-foreground">
            <span className="text-emerald-400 font-bold">Evidence Family K — CI Integrity.</span>
            {" "}Six proposed inventions that complete Guardian Posse's CMII coverage.
            All in <span className="font-mono">preparing</span> stage — formal claims drafted, implementation scaffolded.
          </div>
          {PROPOSALS.map(inv => <InventionCard key={inv.id} inv={inv} />)}
        </TabsContent>
      </Tabs>

      {/* RegContext */}
      {projectId && (
        <RegContextPanel
          projectId={Number(projectId)}
          section="pcm-cmii"
        />
      )}
    </div>
  );
}
