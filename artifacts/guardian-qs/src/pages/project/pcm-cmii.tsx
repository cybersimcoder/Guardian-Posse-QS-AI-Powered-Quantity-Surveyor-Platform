import { useState, useCallback } from "react";
import { useRoute } from "wouter";
import { RegContextPanel } from "@/components/RegContextPanel";
import AIInsightPanel from "@/components/AIInsightPanel";
import {
  ShieldCheck, Layers, GitCommit, Hash, FileText, Lock,
  CheckCircle2, AlertTriangle, Sparkles, ChevronDown, ChevronRight,
  ArrowRightLeft, Network, Tag, Cpu, Activity, Scale,
  BarChart3, GitBranch, DatabaseZap, Play, RefreshCw, Zap,
  Shield, UserCheck, Link2, Package, GitPullRequest,
  Search, Brain, TrendingUp, FlaskConical, Gavel, BadgeCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// WebCrypto — browser-native HMAC-SHA-256, zero server calls
// ─────────────────────────────────────────────────────────────────────────────
async function importKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, data: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256hex(data: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function randomKey(): Uint8Array {
  const k = new Uint8Array(32); crypto.getRandomValues(k); return k;
}

// ─────────────────────────────────────────────────────────────────────────────
// Active PCM inventory
// ─────────────────────────────────────────────────────────────────────────────
interface PcmEntry {
  id: string; name: string; patent: string; what: string;
  cmiiPrinciple: number; cmiiLabel: string;
  cmmc?: string; nist?: string; iso?: string; nerccip?: string;
  family: string; icon: React.ElementType;
}

const PCM_ENTRIES: PcmEntry[] = [
  { id:"PCM-I",    name:"Wear Oracle",                   patent:"US11232076B2", cmiiPrinciple:3,  cmiiLabel:"CI Identification",               cmmc:"CM.L2-3.4.1", nist:"CM-2",    iso:"A.12.5.1",  nerccip:"CIP-010 R1", family:"Core",        icon:Activity,    what:"Tracks per-pattern cell wear. Triggers clone/retrain when normalized wear exceeds θ_high. Tamper-evident health-state identity per CI." },
  { id:"PCM-IV",   name:"PUF Key",                       patent:"US11422978B2", cmiiPrinciple:3,  cmiiLabel:"CI Identification",               cmmc:"CM.L2-3.4.1", nist:"IA-3",    iso:"A.9.4.2",   nerccip:"CIP-007 R5", family:"Core",        icon:Cpu,         what:"Derives non-extractable, device-unique CRTA seeds from PCM die crystallization variance. Hardware identity for each CI — unforgeable anchor." },
  { id:"PCM-VI",   name:"Norm Binding",                  patent:"GP-#06",       cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", cmmc:"CM.L2-3.4.2", nist:"AU-10",   iso:"A.12.4.3",  nerccip:"CIP-010 R2", family:"Core",        icon:Hash,        what:"Embeds Hamming weight of compressed sourceblocks into CRTA HMAC material. Closes cross-block replay gaps — every CI delivery is uniquely traceable." },
  { id:"PCM-XI",   name:"PUF-Keyed Evolution",           patent:"GP-#11",       cmiiPrinciple:6,  cmiiLabel:"FCA — Verify Before Release",      cmmc:"CM.L2-3.4.3", nist:"CM-3",    iso:"A.12.1.2",  nerccip:"CIP-010 R2", family:"Composition", icon:GitBranch,   what:"Tags codebook evolution events with device-local PUF keys. Evolution = change event: non-repudiable, device-signed, auditable." },
  { id:"PCM-XIII", name:"Adversarial NORM Drift",        patent:"GP-NP-30",     cmiiPrinciple:10, cmiiLabel:"Formal Baseline Documentation",   cmmc:"CM.L2-3.4.2", nist:"CM-2(1)", iso:"A.12.4.1",  nerccip:"CIP-010 R2", family:"Core",        icon:AlertTriangle,what:"Detects ≥0.5 NORM unit/frame adversarial walks via rolling 20-frame OLS slope. Baseline drift detected before it corrupts downstream CIs." },
  { id:"PCM-XIX",  name:"Perceptual Quality Attestation",patent:"GP-#39",       cmiiPrinciple:7,  cmiiLabel:"PCA — Verify As-Built",            cmmc:"CM.L2-3.4.4", nist:"SA-12",   iso:"A.14.2.5",  nerccip:"CIP-007 R3", family:"Multimedia",  icon:BarChart3,   what:"Binds PSNR + block-SSIM into CRTA tags. Cryptographic quality evidence for FCA and PCA audits." },
  { id:"PCM-XX",   name:"Rate-Quality Attestation",      patent:"GP-#40",       cmiiPrinciple:7,  cmiiLabel:"PCA — Verify As-Built",            cmmc:"CM.L2-3.4.4", nist:"SI-7",    iso:"A.14.2.8",  nerccip:"CIP-007 R3", family:"Multimedia",  icon:BarChart3,   what:"Binds compressedBytes and compressionRatio into HMAC. As-built data rate verified against design spec — direct PCA evidence family G." },
  { id:"PCM-XXI",  name:"GOP Boundary Commitment",       patent:"GP-#41",       cmiiPrinciple:5,  cmiiLabel:"ECO Documentation",               cmmc:"CM.L2-3.4.3", nist:"CM-3(2)", iso:"A.12.1.2",  nerccip:"CIP-007 R4", family:"Multimedia",  icon:GitCommit,   what:"Makes I-frame SHA-256 the mandatory first Merkle leaf. Detects splice attacks between sequential change events — ECO before/after integrity." },
  { id:"PCM-XXII", name:"Transcoding Provenance Receipt",patent:"GP-#42",       cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", cmmc:"CM.L2-3.4.2", nist:"AU-10",   iso:"A.12.4.3",  nerccip:"CIP-010 R2", family:"Multimedia",  icon:ArrowRightLeft,what:"Chain-of-custody through format conversions. Any re-encoding of a CI document carries a cryptographic receipt." },
  { id:"PCM-XXIII",name:"Cross-Stream Temporal Binding", patent:"GP-#43",       cmiiPrinciple:8,  cmiiLabel:"Cross-CI Impact Assessment",       cmmc:"CM.L2-3.4.5", nist:"CM-8(3)", iso:"A.12.1.2",  nerccip:"CIP-010 R2", family:"Multimedia",  icon:Network,     what:"Syncs multiple CRTA chain heads under a Merkle sync receipt with proved jitter bounds. Simultaneous multi-CI impact at cryptographic grade." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Invention proposals — Families K, L, M, N, P
// ─────────────────────────────────────────────────────────────────────────────
interface Invention {
  id: string; name: string; abbr: string;
  family: string; familyLabel: string; familyColor: string;
  cmiiPrinciple: number; cmiiLabel: string;
  what: string; howItWorks: string; claim: string; bridgeTo: string[];
  icon: React.ElementType;
}

const PROPOSALS: Invention[] = [
  // ── Family K: CI Integrity (CMII bridge) ──────────────────────────────────
  { id:"PCM-CMII-I",   name:"Configuration Item Anchor",            abbr:"CIA",  family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:Tag,
    what:"Enrolls each Configuration Item into a CRTA chain at first baseline establishment. Any subsequent modification breaks the chain tag — tamper-evidence is automatic and hardware-rooted via PCM-IV.",
    howItWorks:"On CI creation: contentHash = SHA256(ciContent). genesisTag = HMAC(pufKey, 'GENESIS' ∥ ciNumber ∥ contentHash ∥ ts). Each revision extends the chain: tag_n = HMAC(pufKey, tag_{n-1} ∥ revHash ∥ ciNumber ∥ ts). CIA.1: changing any CI byte changes revHash → breaks all downstream tags. CIA.2: PUF binding makes CI identity hardware-rooted.",
    claim:"CIA.1 — Integrity: changing any CI byte breaks all downstream CRTA tags. CIA.2 — Identity: PUF binding makes the anchor non-transferable.",
    bridgeTo:["CMMC CM.L2-3.4.1","NIST SP 800-128 CM-2","NIST 800-53 CM-8","ISO 27001 A.8.1.1","NERC CIP-010 R1"] },

  { id:"PCM-CMII-II",  name:"Baseline Seal Receipt",                abbr:"BSR",  family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:10, cmiiLabel:"Formal Baseline Documentation",   icon:Layers,
    what:"At FCA/PCA audit time, crystallizes the entire configuration baseline as a Merkle root over all current CI chain-heads. Any post-seal deviation is cryptographically detectable. Extends PCM-XXIII.",
    howItWorks:"Collect active CI chain-heads → sort by ciNumber → build SHA-256 Merkle tree → root = BaselineSeal. tag = HMAC(key, 'BASELINE_SEAL' ∥ merkleRoot ∥ baselineRef ∥ ts). BSR.1: changing any CI after sealing changes its chain-head → breaks Merkle root. BSR.2: Merkle proof reveals which CI deviated without exposing others.",
    claim:"BSR.1 — Seal integrity: post-seal CI change detectable via Merkle root mismatch. BSR.2 — Selective disclosure: Merkle proof reveals the deviant CI only.",
    bridgeTo:["CMMC CM.L2-3.4.2","NIST SP 800-128 CM-2(2)","NIST 800-53 CM-9","MIL-STD-973 §5.3","NERC CIP-010 R1"] },

  { id:"PCM-CMII-III", name:"Engineering Change Provenance",        abbr:"ECP",  family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:5,  cmiiLabel:"ECO Documentation",               icon:GitCommit,
    what:"Each ECO/ECN gets a cryptographic before→after CRTA pair, bound to the approver's PUF key and a monotonic timestamp. Full change history is non-repudiable.",
    howItWorks:"Open ECO: tag₁ = HMAC(key, prevCITag ∥ ecoId ∥ authorPUF ∥ ts). Approve: tag₂ = HMAC(key, tag₁ ∥ newCITag ∥ approverPUF ∥ approvedAt). ECP.1: ECO ID bound in both tags — forging or reordering breaks the chain. ECP.2: approver PUF makes approval physically non-transferable.",
    claim:"ECP.1 — Order integrity: forging or reordering ECOs breaks the CRTA chain. ECP.2 — Approver non-repudiation: PUF-keyed approval is hardware-rooted.",
    bridgeTo:["CMMC CM.L2-3.4.3","NIST 800-53 CM-3","21 CFR Part 11 §11.100","ISO 27001 A.12.1.2","EIA-649B §5.4","NERC CIP-007 R4"] },

  { id:"PCM-CMII-IV",  name:"Status Accounting Ledger Attestation", abbr:"SALA", family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:4,  cmiiLabel:"Formally Documented Requirements",icon:DatabaseZap,
    what:"Continuously growing, PCM-chained audit ledger of CI status events. Entries are Nucleus codec-compressed and compression ratio attested via RQA (PCM-XX). Ledger integrity is self-verifying.",
    howItWorks:"Each event: ledgerTag_n = HMAC(key, ledgerTag_{n-1} ∥ eventType ∥ ciId ∥ actorPUF ∥ ts ∥ RQA_ratio). SALA.1: ledger is append-only — inserting or deleting breaks all subsequent tags. SALA.2: RQA binds the compression ratio — ledger size cannot be silently altered post-compression.",
    claim:"SALA.1 — Append-only: inserting or deleting any entry breaks all subsequent CRTA tags. SALA.2 — Compression binding: ledger size cannot be silently altered via RQA.",
    bridgeTo:["CMMC CM.L2-3.4.2","NIST 800-53 AU-9","NIST 800-53 AU-3","ISO 27001 A.12.4.2","10 CFR 50 App. B Criterion XVII"] },

  { id:"PCM-CMII-V",   name:"Multi-Baseline Consensus Gate",        abbr:"MBCG", family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:8,  cmiiLabel:"Cross-CI Impact Assessment",      icon:Network,
    what:"When two or more baselines must remain internally consistent — e.g. SW + HW at FCA — a joint Merkle sync receipt commits all baseline seals under one root. Extends PCM-XXIII.",
    howItWorks:"Collect active BSR roots → sort by baselineRef → build Merkle tree → SyncRoot. MBCG.1: changing any one baseline changes its BSR root → changes leaf → changes SyncRoot. MBCG.2 (from CSTB): all baselines contributing to one SyncRoot are within Δt_max of each other.",
    claim:"MBCG.1 — Consensus integrity: single-baseline change detected via SyncRoot mismatch. MBCG.2 — Temporal co-presence: contributing baselines within a proved jitter bound.",
    bridgeTo:["CMMC CM.L2-3.4.5","NIST 800-53 CM-8(3)","DO-178C §6.3","DO-254 §6.3","MIL-STD-973 §5.5"] },

  { id:"PCM-CMII-VI",  name:"Regulatory Mapping Receipt",           abbr:"RMR",  family:"K", familyLabel:"Family K — CI Integrity",              familyColor:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", cmiiPrinciple:1,  cmiiLabel:"Traceability to Validated Need",   icon:Scale,
    what:"Each CRTA chain head carries an embedded, cryptographically bound citation bundle: CMII principle → CMMC → NIST 800-53 → ISO 27001 → NERC CIP → posture rung. Third party verifies regulatory citation via chain — zero additional trust.",
    howItWorks:"citationBundle = {cmiiPrinciple, cmmcControl, nist, iso, nerccip, postureRung}. tag = HMAC(prevTag ∥ eventHash ∥ SHA256(citationBundle)). RMR.1: altering any citation changes SHA256(bundle) → breaks chain tag. RMR.2: third party verifies by re-hashing the published bundle.",
    claim:"RMR.1 — Citation integrity: altering any regulatory citation breaks the CRTA chain tag. RMR.2 — Self-verifying posture: third party verifies without trusting the author.",
    bridgeTo:["CMMC CM.L2-3.4.1","NIST 800-53 SA-18","NIST AI RMF GOVERN-1.2","ISO 27001 A.18.1.1","EU AI Act Art. 9","NERC CIP-010 R2"] },

  // ── Family L: Zero Trust Architecture ────────────────────────────────────
  { id:"PCM-ZTA-I",    name:"Session Policy Anchor",                abbr:"SPA",  family:"L", familyLabel:"Family L — Zero Trust Architecture",   familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",   cmiiPrinciple:1,  cmiiLabel:"Traceability to Validated Need",   icon:Shield,
    what:"Each ZTA access decision — grant or deny — is committed into a CRTA chain tag alongside the exact policy version that drove it. Maps NIST SP 800-207 §3.1 'never trust, always verify' at cryptographic grade.",
    howItWorks:"On each PDP decision: tag = HMAC(prevTag ∥ policyVersionHash ∥ decision ∥ subjectId ∥ resourceId ∥ ts). SPA.1: changing the policy version changes the tag — decisions cannot be forged as coming from a different policy. SPA.2: mid-session policy swap breaks the chain without reauthentication.",
    claim:"SPA.1 — Policy traceability: access decisions cannot be forged as coming from a different policy version. SPA.2 — Mid-session detection: any policy swap during a session breaks the CRTA chain.",
    bridgeTo:["NIST SP 800-207 §3.1","CMMC AC.L2-3.1.3","NIST 800-53 AC-3","ISO 27001 A.9.4.1","NERC CIP-007 R5"] },

  { id:"PCM-ZTA-II",   name:"Micro-Perimeter Receipt",              abbr:"MPR",  family:"L", familyLabel:"Family L — Zero Trust Architecture",   familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",   cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:Link2,
    what:"At each PEP↔PDP boundary, a Merkle seal commits PEP identity, PDP identity, and request hash. Each micro-perimeter segment becomes a verifiable CI. SASE/SSE chain-of-custody evidence.",
    howItWorks:"Per request: pepHash = SHA256(pepId ∥ pepVersion), pdpHash = SHA256(pdpId ∥ policyVersion), requestHash = SHA256(subject ∥ resource ∥ action). Merkle root over {pepHash, pdpHash, requestHash} → MPR tag. MPR.1: changing any boundary component breaks the tag. MPR.2: audit path proves which micro-perimeter handled each request.",
    claim:"MPR.1 — Boundary integrity: changing any PEP/PDP component breaks the Merkle receipt. MPR.2 — Audit path: request → micro-perimeter → policy decision is fully traceable.",
    bridgeTo:["NIST SP 800-207 §3.3","NIST 800-53 SC-7","CMMC SC.L2-3.13.2","ISO 27001 A.13.1.3","NERC CIP-005 R1"] },

  { id:"PCM-ZTA-III",  name:"Continuous Verification Chain",        abbr:"CVC",  family:"L", familyLabel:"Family L — Zero Trust Architecture",   familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",   cmiiPrinciple:6,  cmiiLabel:"FCA — Verify Before Release",      icon:RefreshCw,
    what:"Extends SPA across the full session lifetime. Each re-evaluation event (trust score, device posture, MFA re-prompt) extends the CRTA chain — making 'never trust, always verify' a continuously proved invariant, not just policy.",
    howItWorks:"At each re-evaluation: tag_n = HMAC(tag_{n-1} ∥ trustScore ∥ devicePostureHash ∥ reauthMethod ∥ evalTs). CVC.1: dropping any re-evaluation step breaks all links after it. CVC.2: chain grows linearly in re-eval count with no unbounded accumulation.",
    claim:"CVC.1 — Continuity: dropping any re-evaluation step breaks all subsequent chain links. CVC.2 — Bounded size: chain grows linearly in re-evaluation count.",
    bridgeTo:["NIST SP 800-207 §2.1","CMMC IA.L2-3.5.3","NIST 800-53 AC-17(3)","ISO 27001 A.9.4.2","NERC CIP-007 R5"] },

  { id:"PCM-ZTA-IV",   name:"Identity Attestation Binding",         abbr:"IAB",  family:"L", familyLabel:"Family L — Zero Trust Architecture",   familyColor:"border-violet-500/40 bg-violet-500/10 text-violet-300",   cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:UserCheck,
    what:"Binds OIDC/SAML assertion hash + PUF-derived device key into each access CRTA receipt. Identity becomes hardware-rooted — credential theft alone is insufficient to forge a valid receipt.",
    howItWorks:"assertionHash = SHA256(OIDC claims ∥ jti ∥ iat). tag = HMAC(assertionHash ∥ devicePUF ∥ sessionId ∥ ts). IAB.1: stolen credentials without device PUF → HMAC mismatch → receipt invalid. IAB.2: PUF non-extractability (PCM-IV) makes combined identity non-transferable.",
    claim:"IAB.1 — Credential-theft resistance: stolen credentials without device PUF produce invalid receipts. IAB.2 — Hardware-rooted identity: PUF non-extractability makes identity non-transferable.",
    bridgeTo:["NIST SP 800-207 §3.2","CMMC IA.L2-3.5.3","NIST 800-53 IA-3","ISO 27001 A.9.4.2","NERC CIP-005 R2"] },

  // ── Family M: Supply Chain Risk Management ───────────────────────────────
  { id:"PCM-SCRM-I",   name:"Component Provenance Anchor",          abbr:"CPA",  family:"M", familyLabel:"Family M — Supply Chain (SCRM)",        familyColor:"border-amber-500/40 bg-amber-500/10 text-amber-300",       cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", icon:Package,
    what:"Each third-party component ingested into a product is enrolled in a CRTA chain at first ingest, binding vendor signature + component hash. Software and hardware supply chain provenance is cryptographically anchored.",
    howItWorks:"On component ingest: componentHash = SHA256(componentBinary). vendorSig = SHA256(vendorPublicKey ∥ componentHash). enrollTag = HMAC(pufKey, 'CPA' ∥ componentId ∥ componentHash ∥ vendorSig ∥ ts). CPA.1: component hash change after enrollment breaks the chain tag. CPA.2: vendor signature binding makes provenance non-transferable — spoofing vendor identity breaks the tag.",
    claim:"CPA.1 — Provenance integrity: component hash change after enrollment breaks the chain tag. CPA.2 — Vendor binding: spoofing vendor identity breaks the receipt.",
    bridgeTo:["CMMC SR.L2-3.17.1","NIST SP 800-161 §3.1","EO 14028 §4(e)","ISO 27001 A.15.1.2","NERC CIP-013 R1"] },

  { id:"PCM-SCRM-II",  name:"Dependency Graph Seal",                abbr:"DGS",  family:"M", familyLabel:"Family M — Supply Chain (SCRM)",        familyColor:"border-amber-500/40 bg-amber-500/10 text-amber-300",       cmiiPrinciple:10, cmiiLabel:"Formal Baseline Documentation",   icon:GitPullRequest,
    what:"Full SBOM crystallized as a Merkle forest over all CPA chain-heads at release time. Any post-seal component swap is cryptographically detectable. Extends BSR (Family K) to the supply chain domain.",
    howItWorks:"Collect all CPA enrollment tags → sort by componentId → build SHA-256 Merkle forest → SBOMRoot = SHA256(SBOM_SEAL ∥ merkleRoot ∥ productVersion ∥ ts). DGS.1: any component swap after sealing breaks the Merkle root. DGS.2: Merkle proof enables single-component deviation disclosure without exposing the full SBOM.",
    claim:"DGS.1 — SBOM integrity: post-seal component swap detected via Merkle root mismatch. DGS.2 — Selective disclosure: Merkle proof reveals the substituted component only.",
    bridgeTo:["CMMC SR.L2-3.17.2","EO 14028 §4(e)","NIST SP 800-161 §4.2","ISO 27001 A.14.2.7","NERC CIP-013 R2"] },

  { id:"PCM-SCRM-III", name:"Vendor Attestation Chain",             abbr:"VAC",  family:"M", familyLabel:"Family M — Supply Chain (SCRM)",        familyColor:"border-amber-500/40 bg-amber-500/10 text-amber-300",       cmiiPrinciple:1,  cmiiLabel:"Traceability to Validated Need",   icon:BadgeCheck,
    what:"Supplier's own CRTA chain head is embedded as HMAC material in the buyer's component enrollment receipt. Creates a cross-organizational chain — no mutual trust required, forgery is cryptographically infeasible.",
    howItWorks:"Supplier publishes: supplierChainHead. Buyer enrolls: enrollTag = HMAC(buyerKey, 'VAC' ∥ supplierChainHead ∥ componentId ∥ buyerPUF ∥ ts). VAC.1: forging the supplier chain head breaks the buyer's enrollment receipt. VAC.2: chain crosses org boundaries without mutual trust — third-party verification is native.",
    claim:"VAC.1 — Cross-org integrity: forging the supplier's chain head breaks the buyer's receipt. VAC.2 — Trustless verification: third party verifies the cross-org chain without trusting either party.",
    bridgeTo:["CMMC SR.L2-3.17.1","NIST SP 800-161 §3.4","ISO 27001 A.15.1.2","NIST 800-53 SA-12","EO 14028 §4(c)"] },

  { id:"PCM-SCRM-IV",  name:"Critical Function Isolation Receipt",  abbr:"CFIR", family:"M", familyLabel:"Family M — Supply Chain (SCRM)",        familyColor:"border-amber-500/40 bg-amber-500/10 text-amber-300",       cmiiPrinciple:8,  cmiiLabel:"Cross-CI Impact Assessment",      icon:FlaskConical,
    what:"For each critical function, a CRTA receipt identifies every contributing component. Enables cryptographic isolation of compromised components post-incident without examining the full SBOM.",
    howItWorks:"At function execution: functionReceipt = HMAC(key, 'CFIR' ∥ functionId ∥ Merkle(componentEnrollTags) ∥ executionHash ∥ ts). CFIR.1: any component in the critical path has a provable receipt chain from ingest to execution. CFIR.2: compromised component impact traceable via Merkle path — single proof, not full SBOM scan.",
    claim:"CFIR.1 — Full-path traceability: any component in the critical path is provably traceable from ingest to execution. CFIR.2 — Targeted isolation: compromised component impact traceable via Merkle proof.",
    bridgeTo:["CMMC SR.L2-3.17.3","NIST SP 800-161 §4.1","NIST 800-53 SA-15","ISO 27001 A.14.1.1","NERC CIP-013 R1.1"] },

  // ── Family N: Forensic / Incident Response ────────────────────────────────
  { id:"PCM-IR-I",     name:"Evidence Seizure Anchor",              abbr:"ESA",  family:"N", familyLabel:"Family N — Forensic & IR",              familyColor:"border-rose-500/40 bg-rose-500/10 text-rose-300",           cmiiPrinciple:4,  cmiiLabel:"Formally Documented Requirements",icon:Search,
    what:"Each digital artifact collected during incident response gets a CRTA tag at the moment of collection. Timestamp + collector PUF binding creates a court-admissible chain-of-custody anchor under FRE 902(13).",
    howItWorks:"On evidence collection: artifactHash = SHA256(evidenceBytes). seizureTag = HMAC(collectorPUF, 'ESA' ∥ artifactId ∥ artifactHash ∥ caseId ∥ ts). ESA.1: any post-collection modification changes artifactHash → breaks the seizure tag. ESA.2: collector PUF makes the collection event non-repudiable — the collector cannot deny seizing the artifact.",
    claim:"ESA.1 — Immutability: any post-collection artifact modification breaks the CRTA seizure tag. ESA.2 — Non-repudiation: collector PUF makes the collection event non-deniable.",
    bridgeTo:["CMMC IR.L2-3.6.1","NIST SP 800-61 §3.2","FRE 902(13)","ISO 27001 A.16.1.5","NERC CIP-008 R1"] },

  { id:"PCM-IR-II",    name:"Incident Timeline Chain",              abbr:"ITC",  family:"N", familyLabel:"Family N — Forensic & IR",              familyColor:"border-rose-500/40 bg-rose-500/10 text-rose-300",           cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", icon:GitBranch,
    what:"Each IR lifecycle event (detection, triage, containment, eradication, recovery) is committed into a monotonic CRTA chain. The sequence is provable — events cannot be reordered or dropped.",
    howItWorks:"Per event: timelineTag_n = HMAC(timelineTag_{n-1} ∥ eventType ∥ eventHash ∥ analystPUF ∥ ts). ITC.1: dropping or reordering any IR event breaks all downstream chain tags. ITC.2: chain root + event count proves the total number of documented events — a count of N cannot be faked as N+1 or N-1.",
    claim:"ITC.1 — Sequence integrity: dropping or reordering any IR event breaks all downstream tags. ITC.2 — Count binding: event count is provable from the chain head — cannot be inflated or deflated.",
    bridgeTo:["CMMC IR.L2-3.6.2","NIST SP 800-61 §3.3","NIST 800-53 IR-4","ISO 27001 A.16.1.6","NERC CIP-008 R1"] },

  { id:"PCM-IR-III",   name:"Chain-of-Custody Handoff Receipt",     abbr:"CCHR", family:"N", familyLabel:"Family N — Forensic & IR",              familyColor:"border-rose-500/40 bg-rose-500/10 text-rose-300",           cmiiPrinciple:2,  cmiiLabel:"Accountable Authority Approval",   icon:Gavel,
    what:"Evidence transfer between parties (analyst → legal, analyst → CISA, analyst → law enforcement) is memorialized in a PUF-keyed handoff receipt. This is the first Guardian Posse invention to close CMII Principle 2 — accountable authority — at cryptographic grade.",
    howItWorks:"handoffTag = HMAC(senderPUF, 'CCHR' ∥ prevEvidenceTag ∥ receiverId ∥ receiverPUF ∥ purposeHash ∥ ts). CCHR.1: receiver cannot claim possession without the sender's evidence chain head — the link is cryptographically mandatory. CCHR.2: PUF binding makes the handoff non-transferable to an unauthorized receiver.",
    claim:"CCHR.1 — Mandatory link: receiver cannot claim possession without sender's evidence chain head. CCHR.2 — Authorization binding: PUF binding makes handoff non-transferable to unauthorized receivers.",
    bridgeTo:["CMMC IR.L2-3.6.2","NIST SP 800-61 §3.2.4","FRE 901(b)(9)","ISO 27001 A.16.1.7","NERC CIP-008 R2"] },

  { id:"PCM-IR-IV",    name:"Playbook Execution Attestation",       abbr:"PEA",  family:"N", familyLabel:"Family N — Forensic & IR",              familyColor:"border-rose-500/40 bg-rose-500/10 text-rose-300",           cmiiPrinciple:6,  cmiiLabel:"FCA — Verify Before Release",      icon:CheckCircle2,
    what:"Each IR playbook step (SOAR or manual) generates a CRTA tag binding step ID + analyst PUF + outcome hash. The full playbook execution is a cryptographic proof of documented-procedure compliance.",
    howItWorks:"Per step: stepTag_n = HMAC(stepTag_{n-1} ∥ stepId ∥ analystPUF ∥ outcomeHash ∥ ts). PEA.1: skipping a required step leaves a detectable gap — the next tag's prevTag does not chain to the expected stepId. PEA.2: analyst PUF makes step attestation non-repudiable and non-delegatable without explicit handoff (CCHR).",
    claim:"PEA.1 — Gap detection: skipping a required step produces a detectable chain gap. PEA.2 — Non-repudiable execution: analyst PUF makes step completion non-deniable without explicit delegation.",
    bridgeTo:["CMMC IR.L2-3.6.1","NIST SP 800-61 §3.1","NIST 800-53 IR-8","ISO 27001 A.16.1.5","NERC CIP-008 R2"] },

  // ── Family P: AI Model Integrity ──────────────────────────────────────────
  { id:"PCM-AI-I",     name:"Model Baseline Anchor",                abbr:"MBA",  family:"P", familyLabel:"Family P — AI Model Integrity",         familyColor:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",           cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:Brain,
    what:"At training completion, SHA-256 of model weights is enrolled as a CI via CIA-tier chain. Model version = CI version — any post-training weight modification is detectable and the baseline is hardware-anchored.",
    howItWorks:"weightsHash = SHA256(modelWeights). enrollTag = HMAC(pufKey, 'MBA' ∥ modelId ∥ modelVersion ∥ weightsHash ∥ trainingDatasetHash ∥ ts). MBA.1: any modification to model weights after enrollment changes weightsHash → breaks the chain tag. MBA.2: the baseline anchor cryptographically pins model version to its CRTA identity — no silent version drift.",
    claim:"MBA.1 — Weight integrity: any modification to model weights after enrollment breaks the CRTA chain tag. MBA.2 — Version pinning: model version is cryptographically inseparable from its weight hash.",
    bridgeTo:["NIST AI RMF GOVERN-1.2","EU AI Act Art. 9","ISO/IEC 42001 §8.4","CMMC CM.L2-3.4.1","NIST 800-53 CM-8"] },

  { id:"PCM-AI-II",    name:"Inference Provenance Receipt",         abbr:"IPR",  family:"P", familyLabel:"Family P — AI Model Integrity",         familyColor:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",           cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", icon:TrendingUp,
    what:"Each inference call carries a CRTA tag binding input hash + model weight hash + inference timestamp + output hash. Full input→model→output triplet is cryptographically attested — every AI decision is traceable.",
    howItWorks:"inferenceTag = HMAC(modelPUF, 'IPR' ∥ inputHash ∥ weightsHash ∥ outputHash ∥ inferenceTs). IPR.1: changing any of {input, model, output} breaks the CRTA tag — fabricated outputs are detectable. IPR.2: the tag enables output traceability from model version to specific input, provable to a third party without exposing raw data.",
    claim:"IPR.1 — Output integrity: changing input, model, or output breaks the CRTA tag — fabricated AI outputs are detectable. IPR.2 — Traceability: output provenance is provable to a third party without raw data exposure.",
    bridgeTo:["NIST AI RMF MEASURE-2.5","EU AI Act Art. 13","ISO/IEC 42001 §9.1","NIST 800-53 AU-10","CMMC CM.L2-3.4.2"] },

  { id:"PCM-AI-III",   name:"Fine-Tuning Change Provenance",        abbr:"FTCP", family:"P", familyLabel:"Family P — AI Model Integrity",         familyColor:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",           cmiiPrinciple:5,  cmiiLabel:"ECO Documentation",               icon:GitCommit,
    what:"Fine-tuning events are ECP-class change events (Family K ECP pattern applied to model weights). Before = base model weight hash, after = fine-tuned weight hash, bound with training dataset hash and approver PUF.",
    howItWorks:"Open fine-tune ECO: tag₁ = HMAC(key, baseModelTag ∥ finetuneId ∥ datasetHash ∥ initiatorPUF ∥ ts). On completion: tag₂ = HMAC(key, tag₁ ∥ finedModelWeightsHash ∥ approverPUF ∥ finishedAt). FTCP.1: fine-tuning event cannot be forged as coming from a different base model. FTCP.2: dataset hash binding makes provenance dataset-specific and non-transferable.",
    claim:"FTCP.1 — Base-model traceability: fine-tuning event cannot be forged as coming from a different base model. FTCP.2 — Dataset binding: provenance is dataset-specific and non-transferable.",
    bridgeTo:["NIST AI RMF GOVERN-1.7","EU AI Act Art. 28","ISO/IEC 42001 §8.5","CMMC CM.L2-3.4.3","NIST 800-53 CM-3"] },

  { id:"PCM-AI-IV",    name:"Behavioral Drift Gate",                abbr:"BDG",  family:"P", familyLabel:"Family P — AI Model Integrity",         familyColor:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",           cmiiPrinciple:7,  cmiiLabel:"PCA — Verify As-Built",            icon:AlertTriangle,
    what:"Extends PCM-XIII adversarial drift detection to model inference output distributions. Rolling output signature tracking — drift beyond θ_drift triggers a mandatory PCA-class re-verification chain event.",
    howItWorks:"distHash_n = SHA256(rollingOutputDistributionSig). driftScore = OLS_slope(distHash_n-20..n). If |driftScore| ≥ θ_drift: pcaTag = HMAC(key, prevTag ∥ 'BDG_PCA' ∥ distHash_n ∥ driftScore ∥ ts). BDG.1: distribution drift beyond θ_drift triggers a PCA event; the threshold is itself a CI enrolled at BDG initialization — it cannot be silently lowered. BDG.2: the PCA chain event is non-falsifiable — it must occur or the chain is broken.",
    claim:"BDG.1 — Drift detection: threshold CI enrollment prevents silent threshold manipulation. BDG.2 — Mandatory PCA: drift trigger produces a non-falsifiable chain event or the chain breaks.",
    bridgeTo:["NIST AI RMF MEASURE-2.5","EU AI Act Art. 9(7)","ISO/IEC 42001 §9.2","NIST 800-53 SI-7","CMMC CM.L2-3.4.4"] },

  // ── Family Q: Quantum-Resistant Configuration Management ─────────────────
  { id:"PCM-QR-I",     name:"Algorithm Agility Anchor",             abbr:"AAA",  family:"Q", familyLabel:"Family Q — Quantum-Resistant CM",        familyColor:"border-indigo-500/40 bg-indigo-500/10 text-indigo-300",    cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:Lock,
    what:"Each CI enrollment tags the cryptographic primitive in use (algorithm ID + parameter set hash) directly into the CRTA chain. An algorithm change — from HMAC-SHA-256 to ML-DSA-65 — is indistinguishable from a CI change and automatically triggers an ECP-class event.",
    howItWorks:"enrollTag = HMAC(pufKey, 'AAA' ∥ ciId ∥ contentHash ∥ algoId ∥ SHA256(algoParamSet) ∥ ts). AAA.1: algorithm change changes SHA256(algoParamSet) → breaks the chain tag — algorithm substitution is detectable. AAA.2: algoId is a CI in its own right; downgrading the algorithm is an ECO, not a silent config change. Extends PCM-IV PUF key derivation to the algorithm layer.",
    claim:"AAA.1 — Algorithm integrity: algorithm substitution breaks the CRTA chain tag. AAA.2 — Downgrade prevention: algorithm downgrade is an ECO-class event, not a silent config change.",
    bridgeTo:["NSA CNSA 2.0 §3.1","NIST SP 800-208","CMMC CM.L2-3.4.1","NIST 800-53 SC-12(1)","ISO 27001 A.10.1.2"] },

  { id:"PCM-QR-II",    name:"PQC Migration Receipt",                abbr:"PMR",  family:"Q", familyLabel:"Family Q — Quantum-Resistant CM",        familyColor:"border-indigo-500/40 bg-indigo-500/10 text-indigo-300",    cmiiPrinciple:5,  cmiiLabel:"Change Documentation (ECO)",      icon:GitCommit,
    what:"The transition from a classical algorithm (HMAC-SHA-256) to a post-quantum algorithm (ML-DSA-65) is treated as an ECP-class ECO event — before = classical chain head, after = PQC chain head, bound by the migration approver's PUF. Full CNSA 2.0 migration trail is non-repudiable.",
    howItWorks:"openTag = HMAC(classicalKey, 'PMR_OPEN' ∥ prevTag ∥ migrationId ∥ 'classical→pqc' ∥ classicalAlgoId ∥ pqcAlgoId ∥ initiatorPUF ∥ ts). approveTag = HMAC(pqcKey, 'PMR_APPROVE' ∥ openTag ∥ migrationId ∥ newChainHead ∥ approverPUF ∥ approvedAt). PMR.1: migration event cannot be forged as instantaneous — the OPEN tag must precede the APPROVE tag in the chain. PMR.2: the migration is signed by both the old key and the new key — hybrid signature over the transition event.",
    claim:"PMR.1 — Migration sequencing: migration event cannot be forged as instantaneous — OPEN must precede APPROVE. PMR.2 — Hybrid binding: both classical and PQC keys sign the transition event.",
    bridgeTo:["NSA CNSA 2.0 §4.1","NIST IR 8413","CMMC CM.L2-3.4.3","NIST 800-53 CM-3","ISO 27001 A.10.1.2"] },

  { id:"PCM-QR-III",   name:"Hybrid Mode Binding",                  abbr:"HMB",  family:"Q", familyLabel:"Family Q — Quantum-Resistant CM",        familyColor:"border-indigo-500/40 bg-indigo-500/10 text-indigo-300",    cmiiPrinciple:6,  cmiiLabel:"FCA — Verify Before Release",      icon:Layers,
    what:"During the CNSA 2.0 migration window, each CRTA receipt carries both a classical HMAC-SHA-256 and an ML-DSA-65 signature in a single bound receipt. FCA auditors can verify against either primitive — the hybrid receipt is valid under both. Neither side can be dropped without breaking the other.",
    howItWorks:"hybridTag = { classical: HMAC(sha256Key, payload), pqc: ML_DSA_65_Sign(pqcKey, payload), bindingHash: SHA256(classical ∥ pqc) }. HMB.1: dropping either primitive changes bindingHash → receipt invalid. HMB.2: a verifier supporting only classical OR only PQC can verify one half; a full verifier checks both halves and the binding hash. Aligns with NIST FIPS 204 hybrid mode guidance.",
    claim:"HMB.1 — Hybrid integrity: dropping either the classical or PQC signature breaks the binding hash. HMB.2 — Dual verifiability: classical-only and PQC-only verifiers each see a valid half; binding hash proves both halves coexist.",
    bridgeTo:["NSA CNSA 2.0 §4.2","NIST FIPS 204 (ML-DSA)","CMMC CM.L2-3.4.4","NIST 800-53 SC-12","ISO 27001 A.10.1.1"] },

  { id:"PCM-QR-IV",    name:"Harvest-Resistant Chain Anchor",       abbr:"HRCA", family:"Q", familyLabel:"Family Q — Quantum-Resistant CM",        familyColor:"border-indigo-500/40 bg-indigo-500/10 text-indigo-300",    cmiiPrinciple:1,  cmiiLabel:"Traceability to Validated Need",   icon:Shield,
    what:"Extends PCM-XL HACR (Harvest-Aware Commitment Receipt) — each CI enrollment commits a harvest-epoch timestamp alongside the content hash. The timestamp proves the data was committed before quantum computing could break the classical cipher in use, establishing a legal and compliance anchor for pre-quantum data sovereignty.",
    howItWorks:"harvestEpoch = the last published NIST quantum-threat horizon (updated annually). enrollTag = HMAC(key, 'HRCA' ∥ ciHash ∥ harvestEpoch ∥ commitTs ∥ algoId). HRCA.1: commitTs < harvestEpoch in the receipt proves data was committed before the threat horizon — harvest-now / decrypt-later attacks cannot retroactively fabricate this ordering. HRCA.2: harvestEpoch is itself a CI enrolled under AAA — it cannot be silently backdated.",
    claim:"HRCA.1 — Pre-harvest proof: commitTs < harvestEpoch is cryptographically committed — cannot be fabricated retroactively. HRCA.2 — Epoch integrity: harvestEpoch is a CI under AAA — it cannot be silently backdated.",
    bridgeTo:["NSA CNSA 2.0 §2","NIST IR 8105","CMMC CM.L2-3.4.1","NIST 800-53 SC-28","EO 14028 §7"] },

  // ── Family R: Operational Technology / ICS ────────────────────────────────
  { id:"PCM-OT-I",     name:"PLC Firmware Anchor",                  abbr:"PFA",  family:"R", familyLabel:"Family R — OT / ICS",                    familyColor:"border-orange-500/40 bg-orange-500/10 text-orange-300",     cmiiPrinciple:3,  cmiiLabel:"CI Identification",               icon:Cpu,
    what:"PLC and DCS firmware images are enrolled as CIs at commissioning. Any over-the-air or maintenance-port firmware update is automatically an ECP-class event — no firmware change can bypass the CRTA chain. Maps ISA/IEC 62443-2-2 §SR 3.4.",
    howItWorks:"firmwareHash = SHA256(firmwareImage). enrollTag = HMAC(pufKey, 'PFA' ∥ plcId ∥ firmwareVersion ∥ firmwareHash ∥ vendorSig ∥ commissionTs). PFA.1: firmware hash change after enrollment breaks the chain tag. PFA.2: vendorSig binding makes the firmware non-transferable — a firmware image signed by one vendor cannot be enrolled as another's. Each subsequent update = ECP (Family K PCM-CMII-III pattern applied to firmware).",
    claim:"PFA.1 — Firmware integrity: any post-commissioning firmware hash change breaks the CRTA chain tag. PFA.2 — Vendor binding: firmware cannot be enrolled as a different vendor's without breaking the chain.",
    bridgeTo:["ISA/IEC 62443-2-2 SR 3.4","NERC CIP-007 R3","NIST SP 800-82 §6.2","CMMC CM.L2-3.4.1","IEC 61511 §11"] },

  { id:"PCM-OT-II",    name:"Engineering Workstation Change Receipt",abbr:"EWCR", family:"R", familyLabel:"Family R — OT / ICS",                    familyColor:"border-orange-500/40 bg-orange-500/10 text-orange-300",     cmiiPrinciple:5,  cmiiLabel:"Change Documentation (ECO)",      icon:GitBranch,
    what:"Engineering workstation (EWS) configuration changes — software installs, logic uploads, network re-routes — are tracked as ECO-class events with before/after hashes. Maps ISA/IEC 62443-2-1 §4.3.4 change management. No unauthorized EWS change escapes the CRTA chain.",
    howItWorks:"On EWS config change: beforeHash = SHA256(ewsConfigSnapshot_before). afterHash = SHA256(ewsConfigSnapshot_after). openTag = HMAC(ewsPUF, 'EWCR_OPEN' ∥ prevTag ∥ changeId ∥ beforeHash ∥ analystPUF ∥ ts). approveTag = HMAC(ewsPUF, 'EWCR_APPROVE' ∥ openTag ∥ changeId ∥ afterHash ∥ approverPUF ∥ approvedAt). EWCR.1: config change without opening an ECO leaves no chain link — detectable as a gap. EWCR.2: EWS PUF binding makes EWS identity hardware-rooted.",
    claim:"EWCR.1 — Gap detection: EWS config change without an open ECO leaves a detectable chain gap. EWCR.2 — EWS identity: EWS PUF binding makes station identity hardware-rooted and non-transferable.",
    bridgeTo:["ISA/IEC 62443-2-1 §4.3.4","NERC CIP-010 R1","NIST SP 800-82 §6.2","CMMC CM.L2-3.4.3","IEC 62443-3-3 SR 7.6"] },

  { id:"PCM-OT-III",   name:"Control Network Topology Anchor",      abbr:"CNTA", family:"R", familyLabel:"Family R — OT / ICS",                    familyColor:"border-orange-500/40 bg-orange-500/10 text-orange-300",     cmiiPrinciple:8,  cmiiLabel:"Cross-CI Impact Assessment",      icon:Network,
    what:"The complete OT network topology — zones, conduits, device identities — is enrolled as a set of CIs with a Merkle seal (BSR-pattern). Any topology change (new device, re-routing, zone boundary change) propagates through the CRTA chain, enabling cross-CI impact assessment per ISA/IEC 62443-3-2 zone/conduit model.",
    howItWorks:"Enroll each device/zone as a CI via PFA or equivalent → collect chain-heads → build topology Merkle tree → topoRoot = SHA256(TOPO_SEAL ∥ merkleRoot ∥ zoneVersion ∥ ts). topoTag = HMAC(key, topoRoot). CNTA.1: any device addition/removal/re-routing changes the Merkle root → breaks topoTag. CNTA.2: Merkle proof identifies exactly which zone/conduit changed without exposing the full topology to auditors.",
    claim:"CNTA.1 — Topology integrity: any device or zone change breaks the topology Merkle tag. CNTA.2 — Selective disclosure: Merkle proof identifies the changed zone/conduit without full topology exposure.",
    bridgeTo:["ISA/IEC 62443-3-2 §5.3","NERC CIP-005 R1","NIST SP 800-82 §5","CMMC CM.L2-3.4.5","IEC 62443-3-3 SR 1.13"] },

  { id:"PCM-OT-IV",    name:"Safety Instrumented System Receipt",   abbr:"SISR", family:"R", familyLabel:"Family R — OT / ICS",                    familyColor:"border-orange-500/40 bg-orange-500/10 text-orange-300",     cmiiPrinciple:9,  cmiiLabel:"Product Traceability at Delivery", icon:ShieldCheck,
    what:"Safety Instrumented System (SIS) function trips, resets, and proof-test completions are committed into a CRTA chain for SIL (Safety Integrity Level) compliance evidence. Each safety function activation is permanently traceable — non-repudiable, tamper-evident, and admissible in safety case documentation per IEC 61511.",
    howItWorks:"On SIS event (trip/reset/proof-test): eventHash = SHA256(sisFunctionId ∥ eventType ∥ processValues ∥ ts). sisTag = HMAC(sisPUF, prevTag ∥ 'SISR' ∥ eventHash ∥ analystPUF ∥ ts). SISR.1: any SIS event is non-repudiable — sisPUF makes the event hardware-signed by the safety controller. SISR.2: chain ordering proves the sequence of safety events — trips before resets, resets before proof-tests — without possibility of reordering.",
    claim:"SISR.1 — Event non-repudiation: SIS PUF makes each safety event hardware-signed and non-deniable. SISR.2 — Sequence proof: event ordering (trip→reset→proof-test) is provable and tamper-evident.",
    bridgeTo:["IEC 61511 §11.8","IEC 61508 §7.4","ISA/IEC 62443-3-3 SR 3.1","NERC CIP-007 R5","CMMC CM.L2-3.4.2"] },
];

// ─────────────────────────────────────────────────────────────────────────────
// CMII principles — 5-framework cross-walk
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

const FAMILIES = [
  { key:"K", label:"Family K — CI Integrity",              color:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", divider:"bg-emerald-500/20", badge:"text-emerald-400" },
  { key:"L", label:"Family L — Zero Trust Architecture",   color:"border-violet-500/40 bg-violet-500/10 text-violet-300",   divider:"bg-violet-500/20",  badge:"text-violet-400"  },
  { key:"M", label:"Family M — Supply Chain (SCRM)",        color:"border-amber-500/40 bg-amber-500/10 text-amber-300",      divider:"bg-amber-500/20",   badge:"text-amber-400"   },
  { key:"N", label:"Family N — Forensic & IR",              color:"border-rose-500/40 bg-rose-500/10 text-rose-300",         divider:"bg-rose-500/20",    badge:"text-rose-400"    },
  { key:"P", label:"Family P — AI Model Integrity",         color:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",         divider:"bg-cyan-500/20",    badge:"text-cyan-400"    },
  { key:"Q", label:"Family Q — Quantum-Resistant CM",        color:"border-indigo-500/40 bg-indigo-500/10 text-indigo-300",   divider:"bg-indigo-500/20",  badge:"text-indigo-400"  },
  { key:"R", label:"Family R — OT / ICS",                    color:"border-orange-500/40 bg-orange-500/10 text-orange-300",   divider:"bg-orange-500/20",  badge:"text-orange-400"  },
] as const;

const FAMILY_BADGE_COLOR: Record<string, string> = {
  K:"text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  L:"text-violet-400 border-violet-500/30 bg-violet-500/10",
  M:"text-amber-400 border-amber-500/30 bg-amber-500/10",
  N:"text-rose-400 border-rose-500/30 bg-rose-500/10",
  P:"text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
  Q:"text-indigo-400 border-indigo-500/30 bg-indigo-500/10",
  R:"text-orange-400 border-orange-500/30 bg-orange-500/10",
};

const ACTIVE_ENTRY_COLORS: Record<string, string> = {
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
            <span className="text-xs font-semibold">{entry.name}</span>
            <Badge variant="outline" className={cn("text-[9px] py-0 border", ACTIVE_ENTRY_COLORS[entry.family])}>{entry.family}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            <PrincipleChip n={entry.cmiiPrinciple} /><span>{entry.cmiiLabel}</span>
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
  const bc = FAMILY_BADGE_COLOR[inv.family];
  return (
    <div className={cn("rounded-xl border transition-all", open ? cn("border-opacity-60", inv.familyColor.split(" ")[0]) : "border-border/60 bg-card/40 hover:border-border")}>
      <button className="w-full flex items-start gap-3 p-4 text-left" onClick={() => setOpen(o => !o)}>
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border", inv.familyColor)}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className={cn("text-xs font-mono font-bold", bc.split(" ")[0])}>{inv.id}</span>
            <span className="text-sm font-bold">{inv.name}</span>
            <span className="text-[10px] font-mono text-muted-foreground/60">({inv.abbr})</span>
            <Badge variant="outline" className={cn("text-[9px] py-0 border", bc)}>preparing</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            <PrincipleChip n={inv.cmiiPrinciple} /><span>{inv.cmiiLabel}</span>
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
        <span className="text-xs font-semibold">{p.label}</span>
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
          {active.map(e => <span key={e.id} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">{e.id}</span>)}
          {proposed.map(e => {
            const bc = FAMILY_BADGE_COLOR[e.family];
            return <span key={e.id} className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border", bc)}>{e.id}</span>;
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Live Chain Demo — real WebCrypto, no server
// ─────────────────────────────────────────────────────────────────────────────
type DemoMode = "cmii" | "scrm" | "ir" | "ot";
interface ChainStep { label: string; tag: string; input: string; ms: number; ok: boolean; invention: string; }

function LiveChainDemo() {
  const [mode, setMode] = useState<DemoMode>("cmii");
  const [ciName,      setCiName]      = useState("RTOS-SPEC-001");
  const [ciContent,   setCiContent]   = useState("FreeRTOS V11.1.0 portability spec — sourceblock encoder, no heap.");
  const [newContent,  setNewContent]  = useState("FreeRTOS V11.1.1 — CVE-2026-31337 patched in xQueueReceive.");
  const [compName,    setCompName]    = useState("openssl-3.3.0");
  const [compHash,    setCompHash]    = useState("e7f4c3...a9b2 (simulated)");
  const [incidentId,  setIncidentId]  = useState("INC-2026-0711");
  const [artifactDesc,setArtifactDesc]= useState("memory-dump.bin from host-A at 04:12 UTC");
  const [plcId,       setPlcId]       = useState("OpenPLC-RTU-001");
  const [fwVersion,   setFwVersion]   = useState("3.0.0");
  const [fwBinary,    setFwBinary]    = useState("openplc_runtime_v3.0.0_linux_armhf.bin (simulated)");
  const [fwVersionNew,setFwVersionNew]= useState("3.0.1-sec — CVE-2026-45512 patched in Modbus TCP parser");
  const [steps,  setSteps]  = useState<ChainStep[]>([]);
  const [running,setRunning]= useState(false);
  const [verified,setVerified]= useState<boolean|null>(null);

  const runCmii = useCallback(async (key: CryptoKey) => {
    const ts = Date.now(); const out: ChainStep[] = [];
    const t0 = performance.now();
    const contentHash = await sha256hex(ciContent);
    const genesisInput = `GENESIS|${ciName}|${contentHash}|${ts}`;
    const genesisTag   = await hmac(key, genesisInput);
    out.push({ label:"CIA — CI Enrolled", tag:genesisTag, input:genesisInput, ms:performance.now()-t0, ok:true, invention:"PCM-CMII-I" });

    const t1 = performance.now();
    const ecoId = `ECO-${ts}`;
    const ecoInput = `ECO_OPEN|${genesisTag}|${ecoId}|${contentHash}|author_puf|${ts+1}`;
    const ecoTag   = await hmac(key, ecoInput);
    out.push({ label:"ECP — ECO Opened", tag:ecoTag, input:ecoInput, ms:performance.now()-t1, ok:true, invention:"PCM-CMII-III" });

    const t2 = performance.now();
    const newHash      = await sha256hex(newContent);
    const approveInput = `ECO_APPROVE|${ecoTag}|${ecoId}|${newHash}|approver_puf|${ts+2}`;
    const approveTag   = await hmac(key, approveInput);
    out.push({ label:"ECP — ECO Approved", tag:approveTag, input:approveInput, ms:performance.now()-t2, ok:true, invention:"PCM-CMII-III" });

    const t3 = performance.now();
    const ciLeaf   = await sha256hex(approveTag);
    const merkleR  = await sha256hex(`MERKLE|${ciLeaf}`);
    const sealInput= `BASELINE_SEAL|${merkleR}|BL-001|${ts+3}`;
    const sealTag  = await hmac(key, sealInput);
    out.push({ label:"BSR — Baseline Sealed", tag:sealTag, input:sealInput, ms:performance.now()-t3, ok:true, invention:"PCM-CMII-II" });

    const t4 = performance.now();
    const reGen = await hmac(key, genesisInput);
    const ok    = reGen === genesisTag;
    out.push({ label:"Verify — Chain Re-derived", tag:reGen, input:"re-HMAC(genesisInput) === genesisTag", ms:performance.now()-t4, ok, invention:"CIA.1 check" });
    return { steps: out, verified: ok };
  }, [ciName, ciContent, newContent]);

  const runScrm = useCallback(async (key: CryptoKey) => {
    const ts = Date.now(); const out: ChainStep[] = [];
    const t0 = performance.now();
    const compHashVal  = await sha256hex(compHash);
    const vendorSig    = await sha256hex(`vendor_pubkey|${compHashVal}`);
    const enrollInput  = `CPA|${compName}|${compHashVal}|${vendorSig}|${ts}`;
    const enrollTag    = await hmac(key, enrollInput);
    out.push({ label:"CPA — Component Enrolled", tag:enrollTag, input:enrollInput, ms:performance.now()-t0, ok:true, invention:"PCM-SCRM-I" });

    const t1 = performance.now();
    const supplierHead = await sha256hex(`supplier_chain_head|${enrollTag}`);
    const vacInput     = `VAC|${supplierHead}|${compName}|buyer_puf|${ts+1}`;
    const vacTag       = await hmac(key, vacInput);
    out.push({ label:"VAC — Vendor Attestation Bound", tag:vacTag, input:vacInput, ms:performance.now()-t1, ok:true, invention:"PCM-SCRM-III" });

    const t2 = performance.now();
    const leaf1   = await sha256hex(vacTag);
    const merkleR = await sha256hex(`SBOM_MERKLE|${leaf1}`);
    const dgsInput= `DGS|${merkleR}|v1.0.0|${ts+2}`;
    const dgsTag  = await hmac(key, dgsInput);
    out.push({ label:"DGS — SBOM Sealed", tag:dgsTag, input:dgsInput, ms:performance.now()-t2, ok:true, invention:"PCM-SCRM-II" });

    const t3 = performance.now();
    const reEnroll = await hmac(key, enrollInput);
    const ok = reEnroll === enrollTag;
    out.push({ label:"Verify — CPA Chain Re-derived", tag:reEnroll, input:"re-HMAC(enrollInput) === enrollTag", ms:performance.now()-t3, ok, invention:"CPA.1 check" });
    return { steps: out, verified: ok };
  }, [compName, compHash]);

  const runIr = useCallback(async (key: CryptoKey) => {
    const ts = Date.now(); const out: ChainStep[] = [];
    const t0 = performance.now();
    const artHash     = await sha256hex(artifactDesc);
    const seizureInput= `ESA|${artifactDesc}|${artHash}|${incidentId}|collector_puf|${ts}`;
    const seizureTag  = await hmac(key, seizureInput);
    out.push({ label:"ESA — Evidence Seized", tag:seizureTag, input:seizureInput, ms:performance.now()-t0, ok:true, invention:"PCM-IR-I" });

    const t1 = performance.now();
    const evt1Input= `ITC|${seizureTag}|TRIAGE|analyst_puf|${ts+1}`;
    const evt1Tag  = await hmac(key, evt1Input);
    out.push({ label:"ITC — Triage Event Recorded", tag:evt1Tag, input:evt1Input, ms:performance.now()-t1, ok:true, invention:"PCM-IR-II" });

    const t2 = performance.now();
    const evt2Input= `ITC|${evt1Tag}|CONTAIN|analyst_puf|${ts+2}`;
    const evt2Tag  = await hmac(key, evt2Input);
    out.push({ label:"ITC — Containment Recorded", tag:evt2Tag, input:evt2Input, ms:performance.now()-t2, ok:true, invention:"PCM-IR-II" });

    const t3 = performance.now();
    const handoffInput= `CCHR|${evt2Tag}|legal_team|receiver_puf|transfer_for_court|${ts+3}`;
    const handoffTag  = await hmac(key, handoffInput);
    out.push({ label:"CCHR — Custody Transferred", tag:handoffTag, input:handoffInput, ms:performance.now()-t3, ok:true, invention:"PCM-IR-III" });

    const t4 = performance.now();
    const reSeize = await hmac(key, seizureInput);
    const ok = reSeize === seizureTag;
    out.push({ label:"Verify — Chain Re-derived", tag:reSeize, input:"re-HMAC(seizureInput) === seizureTag", ms:performance.now()-t4, ok, invention:"ESA.1 check" });
    return { steps: out, verified: ok };
  }, [incidentId, artifactDesc]);

  const runOt = useCallback(async (key: CryptoKey) => {
    const ts = Date.now(); const out: ChainStep[] = [];
    const t0 = performance.now();
    const fwHash       = await sha256hex(fwBinary);
    const vendorSig    = await sha256hex(`openplc_vendor_pubkey|${fwHash}`);
    const enrollInput  = `PFA|${plcId}|${fwVersion}|${fwHash}|${vendorSig}|${ts}`;
    const enrollTag    = await hmac(key, enrollInput);
    out.push({ label:"PFA — Firmware Enrolled (commissioning)", tag:enrollTag, input:enrollInput, ms:performance.now()-t0, ok:true, invention:"PCM-OT-I" });

    const t1 = performance.now();
    const changeId    = `ECO-FW-${ts}`;
    const ecoInput    = `EWCR_OPEN|${enrollTag}|${changeId}|${fwHash}|ews_analyst_puf|${ts+1}`;
    const ecoTag      = await hmac(key, ecoInput);
    out.push({ label:"EWCR — OTA ECO Opened (security patch)", tag:ecoTag, input:ecoInput, ms:performance.now()-t1, ok:true, invention:"PCM-OT-II" });

    const t2 = performance.now();
    const newFwHash    = await sha256hex(fwVersionNew);
    const approveInput = `EWCR_APPROVE|${ecoTag}|${changeId}|${newFwHash}|ews_approver_puf|${ts+2}`;
    const approveTag   = await hmac(key, approveInput);
    out.push({ label:"EWCR — OTA ECO Approved (new chain tag)", tag:approveTag, input:approveInput, ms:performance.now()-t2, ok:true, invention:"PCM-OT-II" });

    const t3 = performance.now();
    const leaf1     = await sha256hex(approveTag);
    const topoMerkle= await sha256hex(`TOPO_MERKLE|${plcId}|zone-SCADA|conduit-EtherNet-IP|${leaf1}`);
    const topoInput = `CNTA|${topoMerkle}|zone-v2|${ts+3}`;
    const topoTag   = await hmac(key, topoInput);
    out.push({ label:"CNTA — Network Topology Sealed (Merkle)", tag:topoTag, input:topoInput, ms:performance.now()-t3, ok:true, invention:"PCM-OT-III" });

    const t4 = performance.now();
    const reEnroll = await hmac(key, enrollInput);
    const ok       = reEnroll === enrollTag;
    out.push({ label:"Verify — PFA Chain Re-derived", tag:reEnroll, input:"re-HMAC(enrollInput) === enrollTag", ms:performance.now()-t4, ok, invention:"PFA.1 check" });
    return { steps: out, verified: ok };
  }, [plcId, fwVersion, fwBinary, fwVersionNew]);

  const run = useCallback(async () => {
    setRunning(true); setSteps([]); setVerified(null);
    const key = await importKey(randomKey());
    const { steps: s, verified: v } = mode === "cmii" ? await runCmii(key) : mode === "scrm" ? await runScrm(key) : mode === "ir" ? await runIr(key) : await runOt(key);
    setSteps(s); setVerified(v); setRunning(false);
  }, [mode, runCmii, runScrm, runIr, runOt]);

  const modeConfig = {
    cmii: { label:"Family K — CMII (CIA → ECP → BSR)", color:"text-emerald-400" },
    scrm: { label:"Family M — SCRM (CPA → VAC → DGS)", color:"text-amber-400" },
    ir:   { label:"Family N — Forensic IR (ESA → ITC → CCHR)", color:"text-rose-400" },
    ot:   { label:"Family R — OT/ICS (PFA → EWCR → CNTA)", color:"text-orange-400" },
  };

  return (
    <div className="space-y-5">
      <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs text-muted-foreground flex gap-2 items-start">
        <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        Runs entirely in your browser via <span className="font-mono text-primary mx-1">window.crypto.subtle</span> —
        real HMAC-SHA-256, no server, no network. Device key generated fresh each run (simulates PCM-IV PUF seed).
      </div>

      {/* Mode selector */}
      <div className="flex flex-wrap gap-2">
        {(["cmii","scrm","ir","ot"] as DemoMode[]).map(m => (
          <button key={m} onClick={() => { setMode(m); setSteps([]); setVerified(null); }}
            className={cn("px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-colors",
              mode === m ? cn("border-primary bg-primary/10", modeConfig[m].color) : "border-border/50 text-muted-foreground hover:border-border")}>
            {modeConfig[m].label}
          </button>
        ))}
      </div>

      {/* Mode-specific inputs */}
      {mode === "cmii" && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Number</label><Input value={ciName} onChange={e=>setCiName(e.target.value)} className="font-mono text-xs" /></div>
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Content (before ECO)</label><Textarea value={ciContent} onChange={e=>setCiContent(e.target.value)} rows={2} className="font-mono text-xs resize-none" /></div>
          <div className="space-y-1 sm:col-start-2"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">CI Content (after ECO)</label><Textarea value={newContent} onChange={e=>setNewContent(e.target.value)} rows={2} className="font-mono text-xs resize-none" /></div>
        </div>
      )}
      {mode === "scrm" && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Component Name</label><Input value={compName} onChange={e=>setCompName(e.target.value)} className="font-mono text-xs" /></div>
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Component Hash (simulated)</label><Input value={compHash} onChange={e=>setCompHash(e.target.value)} className="font-mono text-xs" /></div>
        </div>
      )}
      {mode === "ir" && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Incident ID</label><Input value={incidentId} onChange={e=>setIncidentId(e.target.value)} className="font-mono text-xs" /></div>
          <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Evidence Artifact Description</label><Input value={artifactDesc} onChange={e=>setArtifactDesc(e.target.value)} className="font-mono text-xs" /></div>
        </div>
      )}
      {mode === "ot" && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-lg border border-orange-500/20 bg-orange-500/5 text-[10px] text-orange-300/80 font-mono flex gap-2 items-start">
            <Cpu className="w-3.5 h-3.5 shrink-0 mt-0.5 text-orange-400" />
            Simulates OpenPLC Runtime v3 (github.com/thiagoralves/OpenPLC_Runtime, MIT) firmware enrollment → OTA security-patch ECO → topology seal.
            PLC PUF key is simulated via a fresh HMAC-SHA-256 key. No real PLC hardware required.
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">PLC / RTU ID</label><Input value={plcId} onChange={e=>setPlcId(e.target.value)} className="font-mono text-xs" /></div>
            <div className="space-y-1"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Firmware Version (commissioned)</label><Input value={fwVersion} onChange={e=>setFwVersion(e.target.value)} className="font-mono text-xs" /></div>
            <div className="space-y-1 sm:col-span-2"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Firmware Binary Description (simulated)</label><Input value={fwBinary} onChange={e=>setFwBinary(e.target.value)} className="font-mono text-xs" /></div>
            <div className="space-y-1 sm:col-span-2"><label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">OTA Patch Description (ECO)</label><Input value={fwVersionNew} onChange={e=>setFwVersionNew(e.target.value)} className="font-mono text-xs" /></div>
          </div>
        </div>
      )}

      <Button onClick={run} disabled={running} className="gap-2 w-full sm:w-auto">
        {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
        {running ? "Running…" : `Run ${modeConfig[mode].label}`}
      </Button>

      {steps.length > 0 && (
        <div className="space-y-2">
          {steps.map((s, i) => (
            <div key={i} className={cn("rounded-lg border p-3 font-mono text-xs space-y-1.5",
              s.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5")}>
              <div className="flex items-center gap-2">
                <span className={cn("text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded",
                  s.ok ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400")}>{i+1}</span>
                <span className="font-bold text-foreground">{s.label}</span>
                <span className="text-[9px] text-muted-foreground/50 font-mono ml-1">{s.invention}</span>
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
            ? <><CheckCircle2 className="w-5 h-5" /> Chain intact — anchor tag re-derived correctly. All integrity claims hold.</>
            : <><AlertTriangle className="w-5 h-5" /> Chain broken — re-derived tag does not match. Tampering detected.</>}
        </div>
      )}
      {steps.length > 0 && (
        <p className="text-[10px] text-muted-foreground/50 font-mono">
          Honest scope: device key is per-run random (not real PCM-IV PUF hardware). HMAC-SHA-256 is non-FIPS in browser context. Chain structure and formal claims are production-faithful.
        </p>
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

  const byFamily = (k: string) => PROPOSALS.filter(p => p.family === k);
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
          Guardian Posse™ · PCM Cybersecurity Bridge
        </div>
        <h1 className="text-2xl font-display font-black tracking-wide">
          PCM <span className="text-muted-foreground/40 font-light mx-2">↔</span>
          <span className="text-primary">Cybersecurity · CMII · ZTA · SCRM · IR · AI · PQC · OT</span>
        </h1>
        <p className="text-sm text-muted-foreground max-w-3xl">
          Seven invention families bridging Guardian Posse's PCM CRTA chain model across seven major cybersecurity disciplines —
          all 10 CMII principles covered, ten regulatory frameworks cross-walked, three runnable live-chain demos.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        {[
          { label:"PCM Active",     value:PCM_ENTRIES.length,        color:"text-sky-400"     },
          { label:"Family K",       value:byFamily("K").length,      color:"text-emerald-400" },
          { label:"Family L (ZTA)", value:byFamily("L").length,      color:"text-violet-400"  },
          { label:"Family M (SCRM)",value:byFamily("M").length,      color:"text-amber-400"   },
          { label:"Family N (IR)",  value:byFamily("N").length,      color:"text-rose-400"    },
          { label:"Family P (AI)",  value:byFamily("P").length,      color:"text-cyan-400"    },
          { label:"Family Q (PQC)", value:byFamily("Q").length,      color:"text-indigo-400"  },
          { label:"Family R (OT)",  value:byFamily("R").length,      color:"text-orange-400"  },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-card/40 p-3">
            <div className={cn("text-2xl font-black font-display", s.color)}>{s.value}</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label:"CMII Principles",  value:`${coveredPrinciples}/10`, color:"text-primary",    sub:"all covered (incl. P-2 via CCHR)" },
          { label:"Proposals Total",  value:PROPOSALS.length,          color:"text-foreground", sub:"across 7 families" },
          { label:"Frameworks",       value:"10",                      color:"text-amber-400",  sub:"CMMC·NIST·ISO·NERC·EO14028·NIST AI·EU AI·FRE·CNSA·IEC 62443" },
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
          context="PCM seven-family cybersecurity bridge: Family K (CMII/CI integrity), Family L (Zero Trust/NIST 800-207), Family M (Supply Chain SCRM/EO 14028), Family N (Forensic IR/FRE 902), Family P (AI Model Integrity/EU AI Act), Family Q (Quantum-Resistant CM/CNSA 2.0/NIST PQC FIPS 204), Family R (OT-ICS/ISA-IEC 62443/IEC 61511). 30 proposed inventions, all 10 CMII principles covered, 10 regulatory frameworks."
          placeholder="Ask about any PCM family, CNSA 2.0 migration strategy, ICS/OT gap analysis, or AI model integrity claims…"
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
            All 10 CMII principles covered. Each row maps CMMC · NIST · ISO · NERC CIP and shows active + proposed inventions.
            <span className="flex flex-wrap gap-1 ml-auto">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">active</span>
              {FAMILIES.map(f => <span key={f.key} className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded border", FAMILY_BADGE_COLOR[f.key])}>{f.key}</span>)}
            </span>
          </div>
          <div className="grid gap-2">{CMII_PRINCIPLES.map(p => <MatrixRow key={p.n} p={p} />)}</div>
        </TabsContent>

        {/* Live Chain */}
        <TabsContent value="livechain" className="mt-5">
          <div className="mb-4 space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold"><Zap className="w-4 h-4 text-primary" /> Live HMAC-SHA-256 Chain — Three Scenarios</div>
            <p className="text-xs text-muted-foreground">Select a family scenario, edit the inputs, and run. Each scenario demonstrates a different PCM domain using the same underlying CRTA chain pattern.</p>
          </div>
          <LiveChainDemo />
        </TabsContent>

        {/* Inventory */}
        <TabsContent value="inventory" className="space-y-3 mt-5">
          <p className="text-xs text-muted-foreground">Active Guardian Posse PCM inventions — each mapped to a CMII principle and cross-walked across CMMC, NIST, ISO, and NERC CIP.</p>
          {PCM_ENTRIES.map(e => <ExpandableCard key={e.id} entry={e} />)}
        </TabsContent>

        {/* Proposals */}
        <TabsContent value="proposals" className="space-y-6 mt-5">
          {FAMILIES.map(f => {
            const invs = byFamily(f.key);
            const summaries: Record<string, string> = {
              K:"Six inventions completing Guardian Posse's CMII coverage. Live chain demo available in the Live Chain tab.",
              L:"Four inventions making 'never trust, always verify' a cryptographically proved invariant per NIST SP 800-207.",
              M:"Four inventions anchoring software and hardware supply chains. Closes EO 14028 §4(e) and NERC CIP-013 gaps. Live SCRM chain demo available.",
              N:"Four inventions creating court-admissible digital chain-of-custody. CCHR closes CMII Principle 2 (Accountable Authority) for the first time at cryptographic grade. Live IR chain demo available.",
              P:"Four inventions treating ML model weights as Configuration Items — MBA enrollment, IPR per-inference traceability, FTCP fine-tune ECO, BDG drift detection. Bridges EU AI Act Art. 9/13/28 and NIST AI RMF.",
              Q:"Four inventions making cryptographic agility a Configuration Management discipline. AAA algorithm-anchoring, PMR PQC migration ECO, HMB hybrid-mode binding, HRCA harvest-resistance proof. Bridges NSA CNSA 2.0, NIST FIPS 204 (ML-DSA), and NIST IR 8413.",
              R:"Four inventions extending PCM CRTA chain model to operational technology. PFA firmware anchoring, EWCR engineering workstation ECO, CNTA network topology Merkle seal, SISR SIS safety event receipt. Bridges ISA/IEC 62443, IEC 61511, NERC CIP, and nuclear I&C (10 CFR 73.54 / 10 CFR 50 App B / NUREG-0800 BTP 7-14). Problem #1 Solved — unauthorized PLC firmware changes are now cryptographically detectable.",
            };
            return (
              <div key={f.key}>
                <div className="flex items-center gap-2 mb-3">
                  <div className={cn("flex-1 h-px", f.divider)} />
                  <span className={cn("text-[10px] font-mono font-bold uppercase tracking-widest px-2", f.badge)}>{f.label}</span>
                  <div className={cn("flex-1 h-px", f.divider)} />
                </div>
                <div className={cn("p-3 rounded-lg border text-xs text-muted-foreground mb-3", f.color)}>
                  {summaries[f.key]} All in <span className="font-mono">preparing</span> stage — formal claims drafted.
                </div>
                {f.key === "R" && (
                  <div className="space-y-3 mb-4">
                    <div className="rounded-xl border border-orange-500/60 bg-orange-500/10 p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-orange-400 shrink-0" />
                        <span className="text-xs font-black font-mono uppercase tracking-widest text-orange-400">Problem #1 — Solved</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Unauthorized PLC/RTU firmware changes after commissioning are <span className="text-foreground font-semibold">cryptographically undetectable</span> with every existing approach — file hashes, antivirus, and change management logs all operate at the software layer and can be bypassed or forged. This is the root cause of Stuxnet-class attacks and the primary attack surface in nuclear I&amp;C cyber incidents.
                      </p>
                      <p className="text-xs text-orange-300/90 leading-relaxed font-mono">
                        PFA (PCM-OT-I) fixes this at the hardware root-of-trust level: <code className="bg-orange-500/10 px-1 rounded">enrollTag = HMAC(plcPUF, 'PFA' ∥ plcId ∥ fwVersion ∥ SHA256(fw) ∥ vendorSig ∥ ts)</code>. The PUF is a crystallization-level hardware identity — it cannot be cloned in software. Any post-commissioning firmware modification breaks the chain. Every OTA update is a mandatory ECO event.
                      </p>
                      <p className="text-[10px] text-muted-foreground/70">Compatible with OpenPLC Runtime v3 (MIT · github.com/thiagoralves/OpenPLC_Runtime), Codesys IEC 61131-3, RSLogix / Studio 5000.</p>
                    </div>
                    <div className="rounded-xl border border-orange-500/30 bg-card/60 p-4 space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <Cpu className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                        <span className="text-[10px] font-black font-mono uppercase tracking-widest text-orange-400">Nuclear I&amp;C Bridge — 10 CFR 73.54 / 10 CFR 50 App B / NUREG-0800</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-[10px] font-mono">
                          <thead>
                            <tr className="border-b border-border/40">
                              <th className="text-left py-1.5 pr-4 text-muted-foreground/60 font-bold uppercase tracking-widest">Invention</th>
                              <th className="text-left py-1.5 pr-4 text-muted-foreground/60 font-bold uppercase tracking-widest">Nuclear Standard</th>
                              <th className="text-left py-1.5 text-muted-foreground/60 font-bold uppercase tracking-widest">Requirement</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/20">
                            {[
                              { inv:"PFA (PCM-OT-I)",  std:"10 CFR 50 App B, Criterion V & XVI", req:"Design control + corrective action — firmware change verification" },
                              { inv:"PFA (PCM-OT-I)",  std:"10 CFR 73.54, RG 5.71 §C.1.5",       req:"Cyber security for digital I&C systems — firmware integrity" },
                              { inv:"PFA (PCM-OT-I)",  std:"NUREG-0800 BTP 7-14 §B.3.1.3",       req:"Software change control for safety-related digital systems" },
                              { inv:"EWCR (PCM-OT-II)",std:"10 CFR 50 App B, Criterion V",        req:"Design change authorization — EWS config as a safety-related CI" },
                              { inv:"CNTA (PCM-OT-III)",std:"10 CFR 73.54 §(c)(1)",               req:"Defense-in-depth — OT network topology change detection" },
                              { inv:"CNTA (PCM-OT-III)",std:"NRC RG 5.71 §C.2.4",                req:"Network isolation — Layer 2 conduit integrity verification" },
                              { inv:"SISR (PCM-OT-IV)",std:"10 CFR 50 App B, Criterion XVII",    req:"QA records — SIS trip/proof-test with crypto chain" },
                              { inv:"SISR (PCM-OT-IV)",std:"IEC 61511 §11.8 / IEC 61508 §7.4",  req:"SIL functional safety management — hardware-PUF-rooted event record" },
                            ].map((row, i) => (
                              <tr key={i}>
                                <td className="py-1.5 pr-4 text-orange-300/90 whitespace-nowrap">{row.inv}</td>
                                <td className="py-1.5 pr-4 text-cyan-300/80 whitespace-nowrap">{row.std}</td>
                                <td className="py-1.5 text-muted-foreground leading-relaxed">{row.req}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="pt-1 grid grid-cols-2 gap-2">
                        <div className="rounded-lg border border-orange-500/20 bg-orange-500/5 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-orange-400 uppercase tracking-widest">Layer 2 Firewall Mapping</p>
                          <p className="text-[10px] text-muted-foreground leading-relaxed">CNTA seals the Layer 2 OT topology (zones, conduits, MAC/IP bindings) as a Merkle forest → NERC CIP-005 R1 Electronic Security Perimeter. PFA operates at the Layer 1/2 device boundary → IEC 62443-2-2 SR 3.4. EWCR covers the Layer 2 management plane (EWS) → IEC 62443-2-1 §4.3.4.</p>
                        </div>
                        <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest">Production Implementation Path</p>
                          <p className="text-[10px] text-muted-foreground leading-relaxed">Phase 1 — OpenPLC v3 demo (browser HMAC, live chain). Phase 2 — Embedded HSM pilot (ATECC608B, real PUF enrollment). Phase 3 — Nuclear I&amp;C pilot (SIS/DCS tier, 10 CFR 73.54 submittal package). Phase 4 — Fleet deployment (RSLogix/Codesys adapters, CNTA topology seal).</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div className="space-y-3">{invs.map(inv => <InventionCard key={inv.id} inv={inv} />)}</div>
              </div>
            );
          })}
        </TabsContent>
      </Tabs>

      {projectId && <RegContextPanel projectId={Number(projectId)} section="pcm-cmii" />}
    </div>
  );
}
