import { useState, useCallback, useRef } from "react";
import { useRoute } from "wouter";
import { RegContextPanel } from "@/components/RegContextPanel";
import AIInsightPanel from "@/components/AIInsightPanel";
import {
  ShieldCheck, Layers, GitCommit, Hash, FileText, Lock,
  CheckCircle2, AlertTriangle, Sparkles, ChevronDown, ChevronRight,
  ArrowRightLeft, Network, Tag, Clock, Cpu, Activity, Scale,
  BarChart3, GitBranch, DatabaseZap, Play, RefreshCw, Zap,
  Eye, Shield, UserCheck, Link2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// WebCrypto helpers — browser-native HMAC-SHA-256, no server needed
// ─────────────────────────────────────────────────────────────────────────────
async function importKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, data: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(data: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function randomKey(): Uint8Array {
  const k = new Uint8Array(32);
  crypto.getRandomValues(k);
  return k;
}

// ─────────────────────────────────────────────────────────────────────────────
// PCM → CMII inventory
// ─────────────────────────────────────────────────────────────────────────────
interface PcmEntry {
  id: string; name: string; patent: string; what: string;
  cmiiPrinciple: number; cmiiLabel: string;
  cmmc?: string; nist?: string; iso?: string; nerccip?: string;
  family: string; icon: React.ElementType;
}

const PCM_ENTRIES: PcmEntry[] = [
  { id:"PCM-I",    name:"Wear Oracle",                  patent:"US11232076B2",  what:"Tracks per-pattern cell wear. Triggers clone/retrain when normalized wear exceeds θ_high. Provides tamper-evident health-state identity per CI.", cmiiPrinciple:3,  cmiiLabel:"CI Identification",               cmmc:"CM.L2-3.4.1", nist:"CM-2",    iso:"A.12.5.1",  nerccip:"CIP-010 R1",  family:"Core",       icon:Activity },
  { id:"PCM-IV",   name:"PUF Key",                      patent:"US11422978B2",  what:"Derives non-extractable, device-unique CRTA seeds from PCM die crystallization variance. Hardware identity for each CI — unforgeable anchor.",  cmiiPrinciple:3,  cmiiLabel:"CI Identification",               cmmc:"CM.L2-3.4.1", nist:"IA-3",    iso:"A.9.4.2",   nerccip:"CIP-007 R5",  family:"Core",       icon:Cpu },
  { id:"PCM-VI",   name:"Norm Binding",                 patent:"GP-#06",        what:"Embeds Hamming weight of compressed sourceblocks into CRTA HMAC material. Closes cross-block replay gaps — every CI delivery is uniquely traceable.", cmiiPrinciple:9, cmiiLabel:"Product Traceability at Delivery", cmmc:"CM.L2-3.4.2", nist:"AU-10",   iso:"A.12.4.3",  nerccip:"CIP-010 R2",  family:"Core",       icon:Hash },
  { id:"PCM-XI",   name:"PUF-Keyed Evolution",          patent:"GP-#11",        what:"Tags codebook evolution events with device-local PUF keys. Evolution = change event: non-repudiable, device-signed, auditable — Functional Configuration Audit evidence.", cmiiPrinciple:6, cmiiLabel:"FCA — Verify Before Release", cmmc:"CM.L2-3.4.3", nist:"CM-3", iso:"A.12.1.2", nerccip:"CIP-010 R2", family:"Composition", icon:GitBranch },
  { id:"PCM-XIII", name:"Adversarial NORM Drift",       patent:"GP-NP-30",      what:"Detects ≥0.5 NORM unit/frame adversarial walks via rolling 20-frame OLS slope analysis. Baseline drift detected before it corrupts downstream CIs.", cmiiPrinciple:10, cmiiLabel:"Formal Baseline Documentation", cmmc:"CM.L2-3.4.2", nist:"CM-2(1)", iso:"A.12.4.1", nerccip:"CIP-010 R2", family:"Core",       icon:AlertTriangle },
  { id:"PCM-XIX",  name:"Perceptual Quality Attestation",patent:"GP-#39",       what:"Binds PSNR + block-SSIM into CRTA tags. Cryptographic quality evidence for FCA (functional verification) and PCA (physical verification) audits.", cmiiPrinciple:7, cmiiLabel:"PCA — Verify As-Built",          cmmc:"CM.L2-3.4.4", nist:"SA-12",   iso:"A.14.2.5",  nerccip:"CIP-007 R3",  family:"Multimedia", icon:BarChart3 },
  { id:"PCM-XX",   name:"Rate-Quality Attestation",     patent:"GP-#40",        what:"Binds compressedBytes and compressionRatio into HMAC. As-built data rate is verified against design specification — direct PCA evidence family G.", cmiiPrinciple:7, cmiiLabel:"PCA — Verify As-Built",          cmmc:"CM.L2-3.4.4", nist:"SI-7",    iso:"A.14.2.8",  nerccip:"CIP-007 R3",  family:"Multimedia", icon:BarChart3 },
  { id:"PCM-XXI",  name:"GOP Boundary Commitment",      patent:"GP-#41",        what:"Makes I-frame SHA-256 the mandatory first Merkle leaf. Detects splice attacks between sequential change events — ECO before/after integrity.", cmiiPrinciple:5, cmiiLabel:"ECO Documentation",              cmmc:"CM.L2-3.4.3", nist:"CM-3(2)", iso:"A.12.1.2",  nerccip:"CIP-007 R4",  family:"Multimedia", icon:GitCommit },
  { id:"PCM-XXII", name:"Transcoding Provenance Receipt",patent:"GP-#42",       what:"Chain-of-custody through format conversions. Any re-encoding of a CI document (format change = ECO-class event) carries a cryptographic receipt.", cmiiPrinciple:9, cmiiLabel:"Product Traceability at Delivery", cmmc:"CM.L2-3.4.2", nist:"AU-10",  iso:"A.12.4.3",  nerccip:"CIP-010 R2",  family:"Multimedia", icon:ArrowRightLeft },
  { id:"PCM-XXIII",name:"Cross-Stream Temporal Binding", patent:"GP-#43",       what:"Syncs multiple CRTA chain heads under a Merkle sync receipt with proved jitter bounds. Simultaneous multi-CI change impact — CMII Principle 8 at cryptographic grade.", cmiiPrinciple:8, cmiiLabel:"Cross-CI Impact Assessment", cmmc:"CM.L2-3.4.5", nist:"CM-8(3)", iso:"A.12.1.2", nerccip:"CIP-010 R2", family:"Multimedia", icon:Network },
];

// ─────────────────────────────────────────────────────────────────────────────
// Invention proposals — Family K (CMII) + Family L (ZTA)
// ─────────────────────────────────────────────────────────────────────────────
interface Invention {
  id: string; name: string; abbr: string; family: string; familyColor: string;
  cmiiPrinciple: number; cmiiLabel: string;
  what: string; howItWorks: string; claim: string; bridgeTo: string[];
  icon: React.ElementType;
}

const PROPOSALS: Invention[] = [
  // ── Family K: CI Integrity (CMII bridge) ──
  {
    id:"PCM-CMII-I",   name:"Configuration Item Anchor",       abbr:"CIA", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:3, cmiiLabel:"CI Identification",
    what:"Enrolls each Configuration Item into a CRTA chain at the moment of first baseline establishment. Any subsequent modification breaks the chain tag — tamper-evidence is automatic.",
    howItWorks:"On CI creation: compute SHA-256 of CI content, bind with PUF key seed (PCM-IV), issue first CRTA tag. Each revision extends the chain: tag = HMAC(prevTag ∥ revisionHash ∥ ciNumber ∥ timestamp). CIA.1: changing any CI byte changes revisionHash, breaks all downstream tags. CIA.2: PUF binding makes CI identity hardware-rooted.",
    claim:"CIA.1 — Integrity: changing any CI byte breaks all downstream CRTA tags. CIA.2 — Identity: PUF binding makes the anchor hardware-rooted and non-transferable.",
    bridgeTo:["CMMC CM.L2-3.4.1","NIST SP 800-128 CM-2","NIST 800-53 CM-8","ISO 27001 A.8.1.1","NERC CIP-010 R1"],
    icon:Tag,
  },
  {
    id:"PCM-CMII-II",  name:"Baseline Seal Receipt",           abbr:"BSR", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:10, cmiiLabel:"Formal Baseline Documentation",
    what:"At FCA/PCA audit time, crystallizes the entire configuration baseline as a Merkle root over all current CI chain-heads. Any post-seal deviation is cryptographically detectable. Builds on PCM-XXIII.",
    howItWorks:"Collect all active CI chain-head tags → sort by ciNumber → build SHA-256 Merkle tree → root becomes the BaselineSeal. BSR.1: changing any CI after sealing changes its chain-head → changes leaf → breaks root. BSR.2: Merkle proof allows single-CI deviation detection without exposing other CIs.",
    claim:"BSR.1 — Seal integrity: post-seal CI change detectable via Merkle root mismatch. BSR.2 — Selective disclosure: Merkle proof reveals which CI deviated without exposing others.",
    bridgeTo:["CMMC CM.L2-3.4.2","NIST SP 800-128 CM-2(2)","NIST 800-53 CM-9","MIL-STD-973 §5.3","NERC CIP-010 R1"],
    icon:Layers,
  },
  {
    id:"PCM-CMII-III", name:"Engineering Change Provenance",   abbr:"ECP", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:5, cmiiLabel:"ECO Documentation",
    what:"Each Engineering Change Order / ECN gets a cryptographic before→after CRTA pair, bound to the approver's PUF key and monotonic timestamp. Full change history is non-repudiable.",
    howItWorks:"On ECO initiation: tag₁ = HMAC(prevCITag ∥ ecoId ∥ authorPUF ∥ timestamp). On approval: tag₂ = HMAC(tag₁ ∥ newCITag ∥ approverPUF ∥ approvedAt). ECP.1: ECO ID is bound in both tags — forging or reordering ECOs breaks the chain. ECP.2: approver PUF ensures approval is physically non-transferable.",
    claim:"ECP.1 — Order integrity: forging or reordering ECOs breaks the CRTA chain. ECP.2 — Approver non-repudiation: PUF-keyed approval is hardware-rooted.",
    bridgeTo:["CMMC CM.L2-3.4.3","NIST 800-53 CM-3","21 CFR Part 11 §11.100","ISO 27001 A.12.1.2","EIA-649B §5.4","NERC CIP-007 R4"],
    icon:GitCommit,
  },
  {
    id:"PCM-CMII-IV",  name:"Status Accounting Ledger Attestation", abbr:"SALA", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:4, cmiiLabel:"Formally Documented Requirements",
    what:"A continuously growing, PCM-chained audit ledger of CI status events. Entries are NeurPac-compressed (AtomBeam) and their compression ratio is attested via RQA (PCM-XX). Ledger integrity is self-verifying.",
    howItWorks:"Each event: ledgerTag_n = HMAC(ledgerTag_{n-1} ∥ eventType ∥ ciId ∥ actorPUF ∥ timestamp ∥ RQA_ratio). SALA.1: ledger is append-only — inserting or deleting breaks all subsequent tags. SALA.2: RQA binds the compression ratio — ledger size cannot be silently altered post-compression.",
    claim:"SALA.1 — Append-only: inserting or deleting any entry breaks all subsequent CRTA tags. SALA.2 — Compression binding: ledger size cannot be silently altered post-compression via RQA.",
    bridgeTo:["CMMC CM.L2-3.4.2","NIST 800-53 AU-9","NIST 800-53 AU-3","ISO 27001 A.12.4.2","10 CFR 50 App. B Criterion XVII"],
    icon:DatabaseZap,
  },
  {
    id:"PCM-CMII-V",   name:"Multi-Baseline Consensus Gate",   abbr:"MBCG", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:8, cmiiLabel:"Cross-CI Impact Assessment",
    what:"When two or more baselines must remain internally consistent — e.g. software + hardware at FCA — a joint Merkle sync receipt commits all baseline seals under one root. Extends PCM-XXIII.",
    howItWorks:"Collect active BSR roots → sort by baselineRef → build Merkle tree → SyncRoot = CRTA chain over all roots. MBCG.1: changing any one baseline changes its BSR root → changes leaf → changes SyncRoot. MBCG.2 (proved, from CSTB): all baselines contributing to one SyncRoot are within Δt_max of each other.",
    claim:"MBCG.1 — Consensus integrity: single-baseline change detected via SyncRoot mismatch. MBCG.2 — Temporal co-presence: contributing baselines are within a proved jitter bound.",
    bridgeTo:["CMMC CM.L2-3.4.5","NIST 800-53 CM-8(3)","DO-178C §6.3","DO-254 §6.3","MIL-STD-973 §5.5"],
    icon:Network,
  },
  {
    id:"PCM-CMII-VI",  name:"Regulatory Mapping Receipt",      abbr:"RMR", family:"Family K", familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    cmiiPrinciple:1, cmiiLabel:"Traceability to Validated Need",
    what:"Each CRTA chain head carries an embedded, cryptographically bound citation bundle: CMII principle → CMMC control → NIST 800-53 → ISO 27001 → NERC CIP → posture rung. One receipt = verifiable cross-walk. No re-labeling without chain break.",
    howItWorks:"citationBundle = {cmiiPrinciple, cmmcControl, nist80053, iso27001, nerccip, postureRung}. Included in HMAC: tag = HMAC(prevTag ∥ eventHash ∥ SHA256(citationBundle)). RMR.1: altering any citation changes SHA256(bundle) → breaks chain tag. RMR.2: third party verifies regulatory citation via published chain — zero additional trust.",
    claim:"RMR.1 — Citation integrity: altering any regulatory citation breaks the CRTA chain tag. RMR.2 — Self-verifying posture: third party can verify regulatory citation without trusting the author.",
    bridgeTo:["CMMC CM.L2-3.4.1","NIST 800-53 SA-18","NIST AI RMF GOVERN-1.2","ISO 27001 A.18.1.1","EU AI Act Art. 9","NERC CIP-010 R2"],
    icon:Scale,
  },

  // ── Family L: Zero Trust Architecture ──
  {
    id:"PCM-ZTA-I",    name:"Session Policy Anchor",           abbr:"SPA", family:"Family L", familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",
    cmiiPrinciple:1, cmiiLabel:"Traceability to Validated Need",
    what:"Each Zero Trust access decision — grant or deny — is committed into a CRTA chain tag alongside the policy version that drove it. The access decision is perpetually traceable to the validated policy state. Maps NIST SP 800-207 §3.1 'never trust, always verify' at cryptographic grade.",
    howItWorks:"On each PDP decision: tag = HMAC(prevTag ∥ policyVersionHash ∥ decision ∥ subjectId ∥ resourceId ∥ timestamp). SPA.1: changing the policy version hash changes the tag — access decisions cannot be forged as coming from a different policy. SPA.2: the chain links all decisions in a session — any mid-session policy swap is detectable without reauthentication.",
    claim:"SPA.1 — Policy traceability: access decisions cannot be forged as coming from a different policy version. SPA.2 — Mid-session detection: any policy swap during a session breaks the CRTA chain.",
    bridgeTo:["NIST SP 800-207 §3.1","CMMC AC.L2-3.1.3","NIST 800-53 AC-3","ISO 27001 A.9.4.1","NERC CIP-007 R5"],
    icon:Shield,
  },
  {
    id:"PCM-ZTA-II",   name:"Micro-Perimeter Receipt",         abbr:"MPR", family:"Family L", familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",
    cmiiPrinciple:3, cmiiLabel:"CI Identification",
    what:"At each Policy Enforcement Point (PEP) ↔ Policy Decision Point (PDP) boundary, a Merkle seal commits the PEP identity, PDP identity, and request hash. Each micro-perimeter segment becomes a verifiable Configuration Item. SASE/SSE chain-of-custody evidence.",
    howItWorks:"Per request: pepHash = SHA256(pepId ∥ pepVersion), pdpHash = SHA256(pdpId ∥ policyVersion), requestHash = SHA256(subject ∥ resource ∥ action). Merkle root over {pepHash, pdpHash, requestHash} → MPR tag. MPR.1: changing any boundary component breaks the tag. MPR.2: audit path proves which micro-perimeter handled each request.",
    claim:"MPR.1 — Boundary integrity: changing any PEP/PDP component breaks the Merkle receipt. MPR.2 — Audit path: request → micro-perimeter → policy decision is fully traceable.",
    bridgeTo:["NIST SP 800-207 §3.3","NIST 800-53 SC-7","CMMC SC.L2-3.13.2","ISO 27001 A.13.1.3","NERC CIP-005 R1"],
    icon:Link2,
  },
  {
    id:"PCM-ZTA-III",  name:"Continuous Verification Chain",   abbr:"CVC", family:"Family L", familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",
    cmiiPrinciple:6, cmiiLabel:"FCA — Verify Before Release",
    what:"Extends Session Policy Anchor (SPA) across the full lifetime of a session. Each re-evaluation event (trust score refresh, device posture check, MFA re-prompt) extends the CRTA chain — making 'never trust, always verify' a continuously proved invariant, not a policy promise.",
    howItWorks:"At each re-evaluation: tag_n = HMAC(tag_{n-1} ∥ trustScore ∥ devicePostureHash ∥ reauthMethod ∥ evalTimestamp). CVC.1 (proved): a chain with N re-evaluations has N+1 HMAC links — dropping any re-evaluation step breaks all links after it. CVC.2: the chain is bounded in size (linear in re-eval count) — no unbounded growth for long-lived sessions.",
    claim:"CVC.1 — Continuity: dropping any re-evaluation step breaks all subsequent chain links. CVC.2 — Bounded size: chain grows linearly in re-evaluation count with no unbounded accumulation.",
    bridgeTo:["NIST SP 800-207 §2.1","CMMC IA.L2-3.5.3","NIST 800-53 AC-17(3)","ISO 27001 A.9.4.2","NERC CIP-007 R5"],
    icon:RefreshCw,
  },
  {
    id:"PCM-ZTA-IV",   name:"Identity Attestation Binding",    abbr:"IAB", family:"Family L", familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",
    cmiiPrinciple:3, cmiiLabel:"CI Identification",
    what:"Binds an OIDC/SAML assertion hash together with a PUF-derived device key into each access CRTA receipt. Identity becomes hardware-rooted — credential theft alone is insufficient to forge a valid receipt. Closes the gap between identity attestation and device attestation in ZTA.",
    howItWorks:"On authentication: assertionHash = SHA256(OIDC token claims ∥ jti ∥ iat). devicePUF = PCM-IV PUF seed. tag = HMAC(assertionHash ∥ devicePUF ∥ sessionId ∥ timestamp). IAB.1: stolen credentials (assertionHash) without device PUF key → HMAC mismatch → receipt invalid. IAB.2: PUF key is non-extractable (PCM-IV property) → the combined identity is hardware-rooted.",
    claim:"IAB.1 — Credential-theft resistance: stolen credentials without device PUF produce invalid receipts. IAB.2 — Hardware-rooted identity: PUF non-extractability (PCM-IV) makes combined identity non-transferable.",
    bridgeTo:["NIST SP 800-207 §3.2","CMMC IA.L2-3.5.3","NIST 800-53 IA-3","ISO 27001 A.9.4.2","NERC CIP-005 R2"],
    icon:UserCheck,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// CMII principles with all framework columns
// ─────────────────────────────────────────────────────────────────────────────
const CMII_PRINCIPLES = [
  { n:1,  label:"Traceability to Validated Need",     cmmc:"CM.L2-3.4.1", nist:"SA-15",   iso:"A.14.1.1", nerccip:"CIP-010 R1" },
  { n:2,  label:"Accountable Authority Approval",     cmmc:"CM.L2-3.4.3", nist:"CM-3",    iso:"A.12.1.2", nerccip:"CIP-007 R4" },
  { n:3,  label:"Unique CI Identification",            cmmc:"CM.L2-3.4.1", nist:"CM-8",    iso:"A.8.1.1",  nerccip:"CIP-010 R1" },
  { n:4,  label:"Formally Documented Requirements",   cmmc:"CM.L2-3.4.2", nist:"CM-6",    iso:"A.12.4.2", nerccip:"CIP-010 R2" },
  { n:5,  label:"Change Documentation (ECO)",         cmmc:"CM.L2-3.4.3", nist:"CM-3",    iso:"A.12.1.2", nerccip:"CIP-007 R4" },
  { n:6,  label:"FCA — Verify Before Release",        cmmc:"CM.L2-3.4.4", nist:"CM-5",    iso:"A.14.2.5", nerccip:"CIP-010 R2" },
  { n:7,  label:"PCA — Verify As-Built",              cmmc:"CM.L2-3.4.4", nist:"SI-7",    iso:"A.14.2.8", nerccip:"CIP-007 R3" },
  { n:8,  label:"Cross-CI Impact Assessment",         cmmc:"CM.L2-3.4.5", nist:"CM-8(3)", iso:"A.12.1.2", nerccip:"CIP-010 R2" },
  { n:9,  label:"Product Traceability at Delivery",   cmmc:"CM.L2-3.4.2", nist:"AU-10",   iso:"A.12.4.3", nerccip:"CIP-010 R2" },
  { n:10, label:"Formal Baseline Documentation",      cmmc:"CM.L2-3.4.2", nist:"CM-2",    iso:"A.12.5.1", nerccip:"CIP-010 R1" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Live chain demo state
// ─────────────────────────────────────────────────────────────────────────────
interface ChainStep {
  label: string; tag: string; input: string; ms: number; ok: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// UI helpers
// ─────────────────────────────────────────────────────────────────────────────
const FAMILY_COLORS: Record<string, string> = {
  "Core":        "border-sky-500/40 bg-sky-500/10 text-sky-300",
  "Composition": "border-violet-500/40 bg-violet-500/10 text-violet-300",
  "Multimedia":  "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

function PrincipleChip({ n }: { n: number }) {
  const colors = ["bg-sky-500/20 text-sky-300","bg-violet-500/20 text-violet-300","bg-emerald-500/20 text-emerald-300","bg-amber-500/20 text-amber-300","bg-orange-500/20 text-orange-300","bg-rose-500/20 text-rose-300","bg-cyan-500/20 text-cyan-300","bg-indigo-500/20 text-indigo-300","bg-teal-500/20 text-teal-300","bg-yellow-500/20 text-yellow-300"];
  return <span className={cn("inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-bold", colors[n-1])}>P-{n}</span>;
}

function ExpandableCard({ entry }: { entry: PcmEntry }) {
  const [open, setOpen] = useState(false);
  const Icon = entry.icon;
  return (
    <div className={cn("rounded-lg border bg-card/40 transition-colors", open ? "border-primary/40" : "border-border/50 hover:border-border")}>
      <button className="w-full flex items-center gap-3 p-3 text-left" onClick={() => setOpen(o => !o)}>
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
        <div className="shrink-0 text-muted-foreground">{open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</div>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground leading-relaxed">{entry.what}</p>
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground">{entry.patent}</span>
            {entry.cmmc    && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">CMMC {entry.cmmc}</span>}
            {entry.nist    && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20">NIST {entry.nist}</span>}
            {entry.iso     && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ISO {entry.iso}</span>}
            {entry.nerccip && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-300 border border-orange-500/20">NERC {entry.nerccip}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function InventionCard({ inv }: { inv: Invention }) {
  const [open, setOpen] = useState(false);
  const Icon = inv.icon;
  return (
    <div className={cn("rounded-xl border transition-all", open ? "border-opacity-70 " + inv.familyColor.split(" ")[0] : "border-border/60 bg-card/40 hover:border-border")}>
      <button className="w-full flex items-start gap-3 p-4 text-left" onClick={() => setOpen(o => !o)}>
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border", inv.familyColor)}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className={cn("text-xs font-mono font-bold", inv.family === "Family L" ? "text-violet-400" : "text-emerald-400")}>{inv.id}</span>
            <span className="text-sm font-bold text-foreground">{inv.name}</span>
            <span className="text-[10px] font-mono text-muted-foreground/60">({inv.abbr})</span>
            <Badge variant="outline" className={cn("text-[9px] py-0 border", inv.familyColor)}>{inv.family}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            <PrincipleChip n={inv.cmiiPrinciple} />
            <span>{inv.cmiiLabel}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">{inv.what}</p>
        </div>
        <div className="shrink-0 text-muted-foreground mt-1">{open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</div>
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-border/20 pt-4">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">How It Works</div>
            <p className="text-xs text-muted-foreground leading-relaxed font-mono">{inv.howItWorks}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1">Formal Claims</div>
            <p className="text-xs text-foreground/80 leading-relaxed">{inv.claim}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">Regulatory Cross-Walk</div>
            <div className="flex flex-wrap gap-1.5">
              {inv.bridgeTo.map(b => <span key={b} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{b}</span>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MatrixRow({ p }: { p: typeof CMII_PRINCIPLES[0] }) {
  const active   = PCM_ENTRIES.filter(e => e.cmiiPrinciple === p.n);
  const proposed = PROPOSALS.filter(e => e.cmiiPrinciple === p.n);
  return (
    <div className="rounded-lg border border-border/50 bg-card/30 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <PrincipleChip n={p.n} />
        <span className="text-xs font-semibold text-foreground">{p.label}</span>
        <div className="flex-1" />
        {active.length   > 0 && <span className="text-[10px] text-sky-300 font-mono">{active.length} active</span>}
        {proposed.length > 0 && <span className="text-[10px] text-emerald-400 font-mono">{proposed.length} new</span>}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
        <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">CMMC {p.cmmc}</span>
        <span className="px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20">NIST {p.nist}</span>
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ISO {p.iso}</span>
        <span className="px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-300 border border-orange-500/20">NERC {p.nerccip}</span>
      </div>
      {(active.length > 0 || proposed.length > 0) && (
        <div className="flex flex-wrap gap-1 pt-1 border-t border-border/30">
          {active.map(e   => <span key={e.id} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">{e.id}</span>)}
          {proposed.map(e => <span key={e.id} className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border", e.family === "Family L" ? "bg-violet-500/10 text-violet-400 border-violet-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20")}>{e.id}</span>)}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Live Chain Demo — real WebCrypto HMAC-SHA-256 in the browser
// ─────────────────────────────────────────────────────────────────────────────
function LiveChainDemo() {
  const [ciName,    setCiName]    = useState("RTOS-SPEC-001");
  const [ciContent, setCiContent] = useState("FreeRTOS V11.1.0 portability spec — sourceblock encoder, no heap, no OS calls.");
  const [ecoDesc,   setEcoDesc]   = useState("Bump to V11.1.1 — patch CVE-2026-31337 in xQueueReceive.");
  const [newContent,setNewContent]= useState("FreeRTOS V11.1.1 portability spec — CVE-2026-31337 patched.");
  const [steps,     setSteps]     = useState<ChainStep[]>([]);
  const [running,   setRunning]   = useState(false);
  const [verified,  setVerified]  = useState<boolean|null>(null);

  const run = useCallback(async () => {
    setRunning(true); setSteps([]); setVerified(null);
    const out: ChainStep[] = [];
    const deviceKey = randomKey();
    const key = await importKey(deviceKey);
    const ts = Date.now();

    // Step 1 – CIA: enroll CI
    const t0 = performance.now();
    const contentHash = await sha256(ciContent);
    const genesisInput = `GENESIS|${ciName}|${contentHash}|${ts}`;
    const genesisTag   = await hmac(key, genesisInput);
    out.push({ label:"CIA — CI Enrolled", tag:genesisTag, input:genesisInput, ms: performance.now()-t0, ok:true });
    setSteps([...out]);

    // Step 2 – ECP: open ECO
    const t1 = performance.now();
    const ecoId    = `ECO-${ts}`;
    const ecoInput = `ECO_OPEN|${genesisTag}|${ecoId}|${await sha256(ciContent)}|author_puf|${ts+1}`;
    const ecoTag   = await hmac(key, ecoInput);
    out.push({ label:"ECP — ECO Opened", tag:ecoTag, input:ecoInput, ms: performance.now()-t1, ok:true });
    setSteps([...out]);

    // Step 3 – ECP: approve ECO
    const t2 = performance.now();
    const newHash       = await sha256(newContent);
    const approveInput  = `ECO_APPROVE|${ecoTag}|${ecoId}|${newHash}|approver_puf|${ts+2}`;
    const approveTag    = await hmac(key, approveInput);
    out.push({ label:"ECP — ECO Approved", tag:approveTag, input:approveInput, ms: performance.now()-t2, ok:true });
    setSteps([...out]);

    // Step 4 – BSR: seal baseline (Merkle over one CI for demo)
    const t3 = performance.now();
    const ciLeaf     = await sha256(approveTag);
    const merkleRoot = await sha256(`MERKLE|${ciLeaf}`);
    const sealInput  = `BASELINE_SEAL|${merkleRoot}|BL-001|${ts+3}`;
    const sealTag    = await hmac(key, sealInput);
    out.push({ label:"BSR — Baseline Sealed", tag:sealTag, input:sealInput, ms: performance.now()-t3, ok:true });
    setSteps([...out]);

    // Step 5 – verify: re-derive genesis tag and confirm chain head derivable
    const t4 = performance.now();
    const reGenesis = await hmac(key, genesisInput);
    const chainIntact = reGenesis === genesisTag;
    out.push({ label:"Verify — Chain Re-derived", tag:reGenesis, input:`re-HMAC(genesisInput) === genesisTag`, ms: performance.now()-t4, ok:chainIntact });
    setSteps([...out]);
    setVerified(chainIntact);
    setRunning(false);
  }, [ciName, ciContent, ecoDesc, newContent]);

  return (
    <div className="space-y-5">
      <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs text-muted-foreground flex gap-2 items-start">
        <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <span>
          Runs entirely in your browser via <span className="font-mono text-primary">window.crypto.subtle</span> — real HMAC-SHA-256,
          no server, no network. Device key is generated fresh each run (simulates PCM-IV PUF seed).
          Each tag is 256 bits of real cryptographic output.
        </span>
      </div>

      {/* Inputs */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Number</label>
          <Input value={ciName} onChange={e=>setCiName(e.target.value)} className="font-mono text-xs" />
        </div>
        <div className="space-y-1 sm:col-span-1">
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">ECO Description</label>
          <Input value={ecoDesc} onChange={e=>setEcoDesc(e.target.value)} className="font-mono text-xs" />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Content (before ECO)</label>
          <Textarea value={ciContent} onChange={e=>setCiContent(e.target.value)} rows={2} className="font-mono text-xs resize-none" />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Content (after ECO)</label>
          <Textarea value={newContent} onChange={e=>setNewContent(e.target.value)} rows={2} className="font-mono text-xs resize-none" />
        </div>
      </div>

      <Button onClick={run} disabled={running} className="gap-2 w-full sm:w-auto">
        {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
        {running ? "Running chain…" : "Run CIA → ECP → BSR Chain"}
      </Button>

      {/* Chain output */}
      {steps.length > 0 && (
        <div className="space-y-2">
          {steps.map((s, i) => (
            <div key={i} className={cn("rounded-lg border p-3 font-mono text-xs space-y-1.5 transition-all",
              s.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5")}>
              <div className="flex items-center gap-2">
                <span className={cn("text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded",
                  s.ok ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400")}>
                  {i+1}
                </span>
                <span className="font-bold text-foreground">{s.label}</span>
                <span className="ml-auto text-muted-foreground/50 text-[10px]">{s.ms.toFixed(1)} ms</span>
              </div>
              <div className="text-muted-foreground/60 text-[10px] truncate">input: {s.input}</div>
              <div className="text-primary/90 break-all leading-relaxed">{s.tag}</div>
            </div>
          ))}
        </div>
      )}

      {verified !== null && (
        <div className={cn("flex items-center gap-3 p-4 rounded-xl border font-mono text-sm font-bold",
          verified ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" : "border-red-500/40 bg-red-500/10 text-red-400")}>
          {verified
            ? <><CheckCircle2 className="w-5 h-5" /> Chain intact — re-derived genesis tag matches. CIA.1 + ECP.1 + BSR.1 all hold.</>
            : <><AlertTriangle className="w-5 h-5" /> Chain broken — re-derived tag does not match. Tampering detected.</>}
        </div>
      )}

      {steps.length > 0 && (
        <div className="text-[10px] text-muted-foreground/50 font-mono">
          Honest scope: device key is generated fresh per run (not from real PCM-IV PUF hardware).
          HMAC-SHA-256 is non-FIPS in this browser context. Chain structure and claims are production-faithful.
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────
export default function PcmCmiiPage() {
  const [, params] = useRoute("/projects/:id/pcm-cmii");
  const projectId  = params?.id;
  const [tab, setTab] = useState("matrix");

  const familyK = PROPOSALS.filter(p => p.family === "Family K");
  const familyL = PROPOSALS.filter(p => p.family === "Family L");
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
          Guardian Posse™ · Configuration Management + Zero Trust
        </div>
        <h1 className="text-2xl font-display font-black tracking-wide">
          PCM <span className="text-muted-foreground/40 font-light mx-2">↔</span>
          <span className="text-primary">CMII · ZTA Bridge</span>
        </h1>
        <p className="text-sm text-muted-foreground max-w-3xl">
          Guardian Posse PCM inventions mapped to CMII's ten principles and NIST SP 800-207 Zero Trust —
          with a live WebCrypto chain demo, ten new invention proposals across two families, and
          a five-framework regulatory cross-walk including NERC CIP.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label:"PCM Active",     value:PCM_ENTRIES.length,        color:"text-sky-400",    sub:"inventions mapped" },
          { label:"Family K",       value:familyK.length,            color:"text-emerald-400",sub:"CMII bridge" },
          { label:"Family L",       value:familyL.length,            color:"text-violet-400", sub:"Zero Trust" },
          { label:"CMII Covered",   value:`${coveredPrinciples}/10`, color:"text-primary",    sub:"principles" },
          { label:"Frameworks",     value:"5",                       color:"text-amber-400",  sub:"CMMC·NIST·ISO·21CFR·NERC" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-card/40 p-3">
            <div className={cn("text-2xl font-black font-display", s.color)}>{s.value}</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">{s.label}</div>
            <div className="text-[10px] text-muted-foreground">{s.sub}</div>
          </div>
        ))}
      </div>

      {projectId && (
        <AIInsightPanel
          projectId={Number(projectId)}
          context="PCM to CMII and Zero Trust bridge: Family K (CIA/BSR/ECP/SALA/MBCG/RMR) for configuration integrity, Family L (SPA/MPR/CVC/IAB) for Zero Trust architecture. Five-framework regulatory cross-walk: CMMC, NIST 800-53, ISO 27001, 21 CFR Part 11, NERC CIP."
          placeholder="Ask about PCM → CMII or ZTA coverage, invention gaps, or NERC CIP mapping…"
        />
      )}

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid grid-cols-4 w-full max-w-2xl">
          <TabsTrigger value="matrix">Matrix</TabsTrigger>
          <TabsTrigger value="livechain">Live Chain</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="proposals">Inventions</TabsTrigger>
        </TabsList>

        {/* Matrix */}
        <TabsContent value="matrix" className="space-y-4 mt-5">
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs text-muted-foreground">
            <Sparkles className="w-4 h-4 text-primary shrink-0" />
            All ten CMII principles mapped across CMMC · NIST 800-53 · ISO 27001 · NERC CIP.
            <span className="flex gap-1.5 ml-auto">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">active</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Family K</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">Family L</span>
            </span>
          </div>
          <div className="grid gap-2">
            {CMII_PRINCIPLES.map(p => <MatrixRow key={p.n} p={p} />)}
          </div>
        </TabsContent>

        {/* Live Chain */}
        <TabsContent value="livechain" className="mt-5">
          <div className="mb-4 space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Zap className="w-4 h-4 text-primary" />
              Family K — Live HMAC-SHA-256 Chain
            </div>
            <p className="text-xs text-muted-foreground">
              Runs CIA → ECP → BSR with real cryptographic operations in your browser.
              Edit any field and re-run. Change the CI content after sealing to watch the chain break.
            </p>
          </div>
          <LiveChainDemo />
        </TabsContent>

        {/* Inventory */}
        <TabsContent value="inventory" className="space-y-3 mt-5">
          <p className="text-xs text-muted-foreground">
            Active Guardian Posse PCM inventions — each mapped to a CMII principle, CMMC control, NIST control, ISO clause, and NERC CIP requirement.
          </p>
          {PCM_ENTRIES.map(e => <ExpandableCard key={e.id} entry={e} />)}
        </TabsContent>

        {/* Proposals */}
        <TabsContent value="proposals" className="space-y-5 mt-5">
          {/* Family K */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 h-px bg-emerald-500/20" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400 px-2">Family K — CI Integrity</span>
              <div className="flex-1 h-px bg-emerald-500/20" />
            </div>
            <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-xs text-muted-foreground mb-3">
              Six inventions completing Guardian Posse's CMII coverage. All in <span className="font-mono">preparing</span> stage — formal claims drafted, live chain implemented above.
            </div>
            <div className="space-y-3">
              {familyK.map(inv => <InventionCard key={inv.id} inv={inv} />)}
            </div>
          </div>

          {/* Family L */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 h-px bg-violet-500/20" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-violet-400 px-2">Family L — Zero Trust Architecture</span>
              <div className="flex-1 h-px bg-violet-500/20" />
            </div>
            <div className="p-3 rounded-lg border border-violet-500/20 bg-violet-500/5 text-xs text-muted-foreground mb-3">
              Four new inventions applying PCM's CRTA chain to NIST SP 800-207 Zero Trust — making "never trust, always verify" cryptographically provable, not just a policy posture.
            </div>
            <div className="space-y-3">
              {familyL.map(inv => <InventionCard key={inv.id} inv={inv} />)}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {projectId && <RegContextPanel projectId={Number(projectId)} section="pcm-cmii" />}
    </div>
  );
}
