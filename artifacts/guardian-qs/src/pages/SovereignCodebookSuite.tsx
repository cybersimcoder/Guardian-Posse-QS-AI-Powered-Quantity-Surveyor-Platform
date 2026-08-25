import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Database, Filter, Layers, BarChart3, TrendingUp, BookOpen,
  ShieldCheck, GitBranch, Fingerprint, Lock, ChevronDown,
  ChevronUp, CheckCircle2, ArrowRight, Link2, Activity,
  FileText, AlertTriangle
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { hubFetch } from "@/lib/hubToken";

type ApprovedCorpusProfile = {
  corpusId: string;
  profileId: string;
  profileVersion: string;
  domainId: string;
  approvalStatus: "approved";
  expiresAt: string;
  retentionUntil: string;
  purpose: string;
  collectionMethod: string;
  corpusManifestHash: string;
  maxSampleCount: number;
  source: { bytes: number; documentCount: number; contentType: string; sha256: string };
};

type SiftResult = {
  ok: true;
  codebookId: string;
  domainId: string;
  version: string;
  corpusProfile: Record<string, unknown>;
  artifact: { schema: string; sha256: string; entries: number; custody: string; codebookMode: string };
  receipts: Record<string, string>;
};

/* ── FAM-CBS — Codebook Sovereignty Suite ─────────────────────────────────────
 * GP-#1653–#1662 · Guardian Posse IP · Filed 2026-08-01
 *
 * Before a codeword (Ω₁–Ω₄) can exist, a codebook must be built.
 * Before a codebook can be trusted, its sifting process must be audited.
 * FAM-CBS makes the entire codebook lifecycle — from raw corpus to final
 * codeword allocation — cryptographically receipt-anchored and domain-sovereign.
 *
 * CBSSD-CR = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash)
 *
 * The complete provenance loop:
 *   raw corpus → sifted symbols → codebook (CBSSD-CR)
 *     → codewords (VGS Ω₁–Ω₄, VGSSD-CR)
 *       → sovereign bridge → mesh (SPN, SPNSD-CR)
 *         → AI routing (AIR, AIRSD-CR)
 *           → sifting job routed back to domain node ↩
 * ─────────────────────────────────────────────────────────────────────────── */

const INVENTIONS = [
  {
    code: "CBSDI-CR", gp: "#1653",
    icon: Database, color: "#f59e0b",
    title: "Codebook Sifting Domain Inventory Receipt",
    description: "The entry gate to the sifting pipeline. CBSDI-CR seals the corpus profile that seeds the entire sifting process: domain identifier (nuclear/OT/medical/financial), sample count, temporal range, collection methodology, and SHA-256(corpus manifest). This proves that nuclear codebooks were sifted from nuclear data — you cannot substitute a financial corpus and claim a valid nuclear codebook. Without CBSDI-CR, all downstream sifting receipts are unanchored.",
    claims: [
      "CBSDI.1 Domain binding: sha256(domainId ∥ sampleCount ∥ temporalRange ∥ corpusManifest)",
      "CBSDI.2 Cross-domain barrier: domainId must match all downstream CBSCS-CR strata declarations",
      "CBSDI.3 Corpus integrity: SHA-256(corpus manifest) re-verifiable from stored sample index",
    ],
    standards: ["NIST SP 800-188 (de-identification)", "ISO/IEC 19941 §5.4 (data provenance)", "CMMC L2 MP.3.122"],
  },
  {
    code: "CBSFT-CR", gp: "#1654",
    icon: Filter, color: "#f97316",
    title: "Statistical Sifting Transform Receipt",
    description: "The mathematical sifting operation itself. CBSFT-CR seals the algorithm (entropy-weighted K-means, spectral clustering, or GP's proprietary Variance-Balanced Sifting algorithm), hyperparameters (K, convergence threshold, max iterations), and the SHA-256 hash of the transform output (the raw symbol candidates before stratification). If the same corpus is sifted with different hyperparameters, CBSFT-CR will differ — making codebook provenance parametrically auditable.",
    claims: [
      "CBSFT.1 Algorithm binding: sha256(algorithmId ∥ hyperparameters ∥ seed ∥ outputHash)",
      "CBSFT.2 Reproducibility: identical inputs + hyperparameters produce identical CBSFT-CR",
      "CBSFT.3 CBSDI dependency: CBSDI-CR hash embedded — sifting cannot begin without domain inventory",
    ],
    standards: ["NIST SP 800-108 (key derivation analogy)", "IEEE 1857 (data compression)", "ISO/IEC 15444 §A.3"],
  },
  {
    code: "CBSCS-CR", gp: "#1655",
    icon: Layers, color: "#ef4444",
    title: "Corpus Stratification Receipt",
    description: "Domain data is never uniformly distributed — nuclear sensor bursts, OT Modbus frames, and financial tick data each have wildly different frequency profiles. CBSCS-CR seals the stratification: high-occurrence symbols (top 10%), mid-occurrence (10–80%), and rare symbols (bottom 20%), with each stratum's cardinality, entropy, and Gini coefficient. The stratification determines how many codeword bits are allocated to each tier — mis-stratification wastes compression efficiency.",
    claims: [
      "CBSCS.1 Strata binding: sha256(highStrataHash ∥ midStrataHash ∥ rareStrataHash ∥ giniCoeff)",
      "CBSCS.2 Completeness: sum(strata cardinality) must equal total symbol candidates from CBSFT-CR",
      "CBSCS.3 Entropy audit: each stratum's measured entropy within 5% of theoretical Shannon bound",
    ],
    standards: ["Shannon entropy (IEEE 1948)", "Huffman coding optimality theorem", "NIST SP 800-90B §3.1 (entropy estimation)"],
  },
  {
    code: "CBSEC-CR", gp: "#1656",
    icon: BarChart3, color: "#dc2626",
    title: "Entropy Calibration Receipt",
    description: "The compression proof. CBSEC-CR seals the optimal coding parameters derived from the stratified distribution: theoretical compression bound (Shannon), actual measured compression ratio on a held-out validation set, gap (efficiency loss from practical implementation), and the coding scheme selected (Huffman / arithmetic / ANS). This is the receipt that backs GP's compression efficiency claims — not a marketing number but a cryptographically sealed, re-verifiable benchmark.",
    claims: [
      "CBSEC.1 Bound binding: sha256(theoreticalBound ∥ measuredRatio ∥ gap ∥ codingScheme)",
      "CBSEC.2 Validation set integrity: SHA-256(validationSet) must match CBSDI-CR held-out split",
      "CBSEC.3 Gap ceiling: efficiency gap must be < 8% of theoretical bound for CBSEC-CR to issue",
    ],
    standards: ["Shannon source coding theorem", "IEEE 1857.11 (video compression)", "ITU-T H.265 §A.2 (rate-distortion)"],
  },
  {
    code: "CBSVA-CR", gp: "#1657",
    icon: TrendingUp, color: "#b91c1c",
    title: "Variance-Anchored Symbol Receipt",
    description: "High-variance outlier symbols — rare but high-energy events that occur unpredictably — are the adversary of efficient compression. If left unanchored, outliers inflate average code length. CBSVA-CR seals the variance analysis: identifies symbols whose within-stratum variance exceeds 2σ, allocates them to a dedicated outlier codeword pool, and seals the allocation. The outlier pool has its own mini-codebook — a codebook within the codebook — with dedicated receipts.",
    claims: [
      "CBSVA.1 Outlier binding: sha256(outlierSymbolHashes ∥ varianceThreshold ∥ poolAllocation)",
      "CBSVA.2 2σ gate: only symbols with within-stratum variance > 2σ enter the outlier pool",
      "CBSVA.3 Pool integrity: outlier pool cardinality + main codebook cardinality = total symbol space",
    ],
    standards: ["Kolmogorov complexity (outlier theory)", "NIST SP 800-90B §6.3 (variance analysis)", "IEEE 754 (floating-point representation of variance)"],
  },
  {
    code: "CBSCP-CR", gp: "#1658",
    icon: BookOpen, color: "#9f1239",
    title: "Codebook Composition Receipt",
    description: "The assembly step. CBSCP-CR seals the final codebook construction: stratified main symbols from CBSCS-CR + entropy-calibrated bit allocations from CBSEC-CR + outlier pool from CBSVA-CR, all assembled into a Merkle tree where each leaf is one codeword entry. The codebookMerkleRoot proves the complete codeword set without requiring a verifier to hold the entire codebook — they can spot-check any codeword entry against the root.",
    claims: [
      "CBSCP.1 Merkle assembly: codebookMerkleRoot = merkle(all codeword entries sorted by symbol_id)",
      "CBSCP.2 Entry format: each leaf = sha256(symbol_id ∥ codeword_bits ∥ bit_length ∥ stratum)",
      "CBSCP.3 Three-input composition: CBSCS-CR + CBSEC-CR + CBSVA-CR all embedded as parent receipts",
    ],
    standards: ["RFC 6962 (Certificate Transparency Merkle trees)", "NIST SP 800-57 §5.6", "ISO/IEC 18033-3 (key derivation analogy)"],
  },
  {
    code: "CBSGA-CR", gp: "#1659",
    icon: ShieldCheck, color: "#881337",
    title: "Codebook Governance Attestation Receipt",
    description: "The cryptographic seal that makes the codebook a governed artifact. CBSGA-CR = HMAC(K_codebook, codebookMerkleRoot ∥ domainId ∥ version ∥ ts) where K_codebook is derived from CBSDI-CR — the governance key is corpus-bound. Any compression operation using this codebook must reference CBSGA-CR to prove it used a governed version. A codebook without CBSGA-CR cannot issue CBSRV-CR (revision gate) — it is ungoverned.",
    claims: [
      "CBSGA.1 Governance seal: HMAC(K_codebook, codebookMerkleRoot ∥ domainId ∥ version ∥ ts)",
      "CBSGA.2 Corpus-bound key: K_codebook = HMAC(CBSDI-CR, domainId ∥ version)",
      "CBSGA.3 Compression prerequisite: any PCM^RTOS compression run must embed CBSGA-CR hash",
    ],
    standards: ["FIPS 198-1 (HMAC)", "NIST SP 800-57 Part 1 Rev 5 (key management)", "CMMC L2 SC.3.177"],
  },
  {
    code: "CBSRV-CR", gp: "#1660",
    icon: GitBranch, color: "#7f1d1d",
    title: "Codebook Revision Gate Receipt",
    description: "Version control for codebook evolution. A codebook CANNOT be silently updated — the CBSRV-CR revision gate requires: previous CBSGA-CR, new CBSGA-CR, delta hash (the diff between old and new symbol sets), and a reviewer co-signature. CBSRV-CR = SHA-256(CBSGA-CR_prev ∥ CBSGA-CR_new ∥ deltaHash ∥ reviewerSig). Without CBSRV-CR, a codebook update is a fork — a new unrelated codebook, not an evolution of the old one. This prevents 'codebook laundering' where an attacker silently substitutes a weaker codebook.",
    claims: [
      "CBSRV.1 Revision chain: sha256(CBSGA-CR_prev ∥ CBSGA-CR_new ∥ deltaHash ∥ reviewerSig)",
      "CBSRV.2 Continuity invariant: symbol_id namespace must be preserved (no symbol re-assignment)",
      "CBSRV.3 Codebook laundering prevention: silent replacement without CBSRV-CR invalidates all CBSGA-CR claims",
    ],
    standards: ["RFC 5280 §4.2.1.9 (certificate policy constraints)", "NIST SP 800-57 §5.6.1 (key transitions)", "FedRAMP SA-10 (developer configuration management)"],
  },
  {
    code: "CBSGF-CR", gp: "#1661",
    icon: Fingerprint, color: "#6b21a8",
    title: "Codebook Sovereignty Fusion Receipt",
    description: "The fusion receipt for the entire CBS chain. K_cbs = HMAC-SHA256(CBSDI-CR, domainId ∥ ts). CBSGF-CR = HMAC(K_cbs, CBSFT-CR ∥ CBSCS-CR ∥ CBSEC-CR ∥ CBSVA-CR ∥ CBSCP-CR ∥ CBSGA-CR ∥ CBSRV-CR). A complete codebook provenance audit verifiable from CBSGF-CR alone — seven invention heads fused under a corpus-bound key. Auditors verifying a specific compression run need only present CBSGF-CR to prove the full sifting provenance.",
    claims: [
      "CBSGF.1 Seven-head fusion: HMAC(K_cbs, FT∥CS∥EC∥VA∥CP∥GA∥RV)",
      "CBSGF.2 Corpus-bound key: K_cbs = HMAC(CBSDI-CR, domainId ∥ ts) — inventory-anchored",
      "CBSGF.3 Audit surface: single primitive for full codebook sifting provenance audits",
    ],
    standards: ["NIST SP 800-108 (KDF)", "RFC 2104 (HMAC)", "ISO/IEC 19941 §6.2 (audit trail)"],
  },
  {
    code: "CBSSD-CR", gp: "#1662",
    icon: Lock, color: "#4c1d95",
    title: "Codebook Sovereignty Declaration",
    description: "Terminal receipt of FAM-CBS. CBSSD-CR = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash). The inclusion of AIRSD-CR is the architectural loop-close: the AI Intelligence Router (FAM-AIR) routed the sifting computation to the right domain mesh node — the routing decision informed which corpus was available for sifting. CBSSD-CR proves the codebook was: (1) sifted from the right domain corpus, (2) built with entropy-optimal parameters, (3) governed with version control, and (4) dispatched via the sovereign AI routing layer. It is the genesis receipt that any future codeword (Ω₁–Ω₄) in VGS can reference to prove its symbol allocation is domain-grounded.",
    claims: [
      "CBSSD.1 Loop-close: SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash)",
      "CBSSD.2 AIR dependency: AIRSD-CR embeds SPNSD-CR — codebook sovereignty inherits full mesh + AI governance chain",
      "CBSSD.3 Codeword genesis: VGS Ω codewords may include CBSSD-CR as optional provenance anchor",
    ],
    standards: ["NIST AI RMF 2.0 MAP-5.2 (data provenance)", "EU AI Act Art. 10 (training data)", "FedRAMP SA-9 · CMMC L2 SC.3.177 · NERC CIP-007-6"],
  },
];

const SIFT_STAGES = [
  { label: "Domain Inventory",       receipt: "CBSDI-CR", color: "#f59e0b", desc: "Which corpus? Which domain?" },
  { label: "Statistical Sift",       receipt: "CBSFT-CR", color: "#f97316", desc: "Extract raw symbol candidates" },
  { label: "Stratify",               receipt: "CBSCS-CR", color: "#ef4444", desc: "High / mid / rare frequency tiers" },
  { label: "Entropy Calibrate",      receipt: "CBSEC-CR", color: "#dc2626", desc: "Optimal bit allocation + proof" },
  { label: "Anchor Variance",        receipt: "CBSVA-CR", color: "#b91c1c", desc: "Outlier pool for 2σ symbols" },
  { label: "Compose Codebook",       receipt: "CBSCP-CR", color: "#9f1239", desc: "Merkle tree of all codewords" },
  { label: "Govern",                 receipt: "CBSGA-CR", color: "#881337", desc: "HMAC seal — corpus-bound key" },
  { label: "Version Gate",           receipt: "CBSRV-CR", color: "#7f1d1d", desc: "No silent codebook replacement" },
  { label: "Fuse",                   receipt: "CBSGF-CR", color: "#6b21a8", desc: "7-head HMAC under K_cbs" },
  { label: "Declare",                receipt: "CBSSD-CR", color: "#4c1d95", desc: "AIRSD-CR ∥ codebookRoot — loop closed" },
];

const ICONS: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  "CBSDI-CR": Database, "CBSFT-CR": Filter, "CBSCS-CR": Layers,
  "CBSEC-CR": BarChart3, "CBSVA-CR": TrendingUp, "CBSCP-CR": BookOpen,
  "CBSGA-CR": ShieldCheck, "CBSRV-CR": GitBranch, "CBSGF-CR": Fingerprint, "CBSSD-CR": Lock,
};

const CROSS_LINKS = [
  { label: "AI Intelligence Router", href: "/sovereign-ai-router",        badge: "AIRSD-CR", desc: "Routed the sifting job — AIRSD-CR embedded in CBSSD-CR", color: "#818cf8" },
  { label: "VeriGate Sovereign Bridge", href: "/verigate-sovereign-bridge", badge: "VGSSD-CR", desc: "Ω₁–Ω₄ codewords gain CBSSD-CR provenance anchor", color: "#22c55e" },
  { label: "Sovereign Platform Network", href: "/sovereign-platform-network", badge: "SPNSD-CR", desc: "Mesh node that served the domain corpus", color: "#10b981" },
];

export default function SovereignCodebookSuite() {
  const { userId } = useAuth();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [siftStatus, setSiftStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [siftResult, setSiftResult] = useState<SiftResult | null>(null);
  const [siftError, setSiftError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ApprovedCorpusProfile[]>([]);
  const [profilesStatus, setProfilesStatus] = useState<"loading" | "ready" | "error">("loading");
  const [selectedProfile, setSelectedProfile] = useState("profile-only");

  useEffect(() => {
    let active = true;
    async function loadProfiles() {
      setProfilesStatus("loading");
      try {
        const res = await hubFetch(`${getApiBase()}/api/cbs/corpora/profiles`, {
          method: "GET",
          headers: apiHeaders(),
        }, userId);
        const data = await res.json() as { profiles?: unknown };
        if (!res.ok || !Array.isArray(data.profiles)) throw new Error("Approved corpus profiles are unavailable");
        const approved = data.profiles.filter((value): value is ApprovedCorpusProfile => {
          if (!value || typeof value !== "object") return false;
          const profile = value as Partial<ApprovedCorpusProfile>;
          return profile.approvalStatus === "approved" &&
            typeof profile.profileId === "string" &&
            typeof profile.profileVersion === "string" &&
            typeof profile.corpusManifestHash === "string";
        });
        if (!active) return;
        setProfiles(approved);
        setProfilesStatus("ready");
      } catch {
        if (!active) return;
        setProfiles([]);
        setProfilesStatus("error");
      }
    }
    void loadProfiles();
    return () => { active = false; };
  }, [userId]);

  async function runSiftDemo() {
    setSiftStatus("loading");
    setSiftError(null);
    try {
      const approved = profiles.find(profile => `${profile.profileId}@${profile.profileVersion}` === selectedProfile);
      if (selectedProfile !== "profile-only" && !approved) {
        throw new Error("Select an approved, non-expired corpus profile before building.");
      }
      const res = await hubFetch(`${getApiBase()}/api/cbs/sift`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(approved ? {
          sourceMode: "approved-corpus",
          corpusProfileId: approved.profileId,
          corpusProfileVersion: approved.profileVersion,
          sampleCount: Math.min(100000, approved.maxSampleCount),
          version: "1.0.0",
        } : {
          sourceMode: "profile-only",
          sampleCount: 100000,
          version: "1.0.0",
        }),
      }, userId);
      const data = await res.json() as Partial<SiftResult> & { error?: unknown };
      const profile = data.corpusProfile;
      const validApprovedResult = approved &&
        profile && typeof profile === "object" &&
        profile.kind === "approved-corpus" &&
        profile.approvalStatus === "approved" &&
        profile.profileId === approved.profileId &&
        profile.profileVersion === approved.profileVersion;
      const validProfileOnlyResult = !approved &&
        profile && typeof profile === "object" &&
        profile.kind === "synthetic-provenance";
      if (!res.ok || data.ok !== true || !data.codebookId || !data.artifact || !data.receipts || (!validApprovedResult && !validProfileOnlyResult)) {
        throw new Error(typeof data.error === "string" ? data.error : `Sifting failed (${res.status})`);
      }
      setSiftResult(data as SiftResult);
      setSiftStatus("done");
    } catch (error) {
      setSiftError(error instanceof Error ? error.message : "Sifting failed");
      setSiftStatus("error");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Codebook Sovereignty Suite — FAM-CBS | Guardian QS"
        description="FAM-CBS: 10 inventions making the PCM codebook sifting process cryptographically receipt-anchored. From raw corpus to CBSSD-CR — the genesis receipt for all Ω codewords."
      />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="pointer-events-none absolute inset-0" style={{
          background: "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(245,158,11,0.07) 0%, rgba(76,29,149,0.07) 60%, transparent 100%)"
        }} />
        <div className="relative mx-auto max-w-5xl px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/5 text-amber-400 text-xs font-mono mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
            FAM-CBS · GP-#1653–#1662 · Codebook Sovereignty Suite
          </div>

          <h1 className="text-5xl sm:text-7xl font-display font-black tracking-tight mb-6">
            <span className="text-foreground">Codebook</span>{" "}
            <span style={{ background: "linear-gradient(135deg, #f59e0b 0%, #ef4444 40%, #4c1d95 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
              Sovereignty
            </span>
          </h1>

          <p className="text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed mb-4">
            Before a codeword (Ω) exists, a codebook must be built.
            Before a codebook can be trusted, its <strong className="text-amber-300">sifting process</strong> must be audited.
            FAM-CBS makes every step — from raw corpus to final symbol allocation — a cryptographic receipt.
          </p>

          <p className="text-sm font-mono text-amber-400/50 mb-8">
            CBSDI-CR · CBSFT-CR · CBSCS-CR · CBSEC-CR · CBSVA-CR · CBSCP-CR · CBSGA-CR · CBSRV-CR · CBSGF-CR · CBSSD-CR
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/30 bg-amber-500/8 text-sm font-mono text-amber-300 mb-3">
            <Lock className="h-4 w-4" />
            CBSSD-CR = SHA-256(CBSGF-CR ∥{" "}
            <span className="text-violet-400 font-bold">AIRSD-CR</span>
            {" "}∥ codebookRoot ∥ domainHash)
          </div>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            The AI router dispatched the sifting job. The routing receipt is embedded in the codebook declaration.
            Sifting → codebook → codewords → VGS → SPN → AIR → sifting. <strong className="text-slate-400">The loop is closed.</strong>
          </p>
        </div>
      </section>

      {/* ── Sifting pipeline ── */}
      <section className="border-b border-border/40 py-16 px-6">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-amber-400/60 mb-2">Sifting Pipeline — 10 Stages</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">From raw corpus to governed codeword. Every step receipted.</h2>
          </div>
          <div className="grid gap-2">
            {SIFT_STAGES.map((s, i) => (
              <motion.div key={s.receipt} initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }} transition={{ duration: 0.35, delay: i * 0.06 }}
                className="flex items-center gap-4 p-3.5 rounded-xl border border-white/8 hover:bg-white/3 transition-colors">
                <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold"
                  style={{ background: `${s.color}18`, border: `1px solid ${s.color}35`, color: s.color }}>{i + 1}</div>
                <span className="text-[11px] font-mono font-bold w-24 shrink-0" style={{ color: s.color }}>{s.receipt}</span>
                <span className="text-sm font-semibold text-slate-300 w-36 shrink-0">{s.label}</span>
                <span className="text-xs text-slate-500 flex-1">{s.desc}</span>
                {i === 9 && <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-violet-500/30 text-violet-400 shrink-0">LOOP CLOSED</span>}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 10 inventions ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-amber-400/60 mb-2">10 Patent Inventions · GP-#1653–#1662</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">The codebook creation process. Fully auditable.</h2>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map((inv, i) => {
              const open = expanded === i;
              const IconComp = ICONS[inv.code] ?? Lock;
              return (
                <motion.div key={inv.code} initial={{ opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }} transition={{ duration: 0.35, delay: i * 0.04 }}
                  className="rounded-xl border border-white/8 overflow-hidden">
                  <button onClick={() => setExpanded(open ? null : i)}
                    className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/3 transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: `${inv.color}14`, border: `1px solid ${inv.color}28` }}>
                      <IconComp className="h-4 w-4" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                        <span className="text-[11px] font-mono font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-[10px] font-mono text-slate-600">GP-{inv.gp}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/6 text-emerald-400/70">Patent application filed 2026-08-01</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-200">{inv.title}</p>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />}
                  </button>
                  <AnimatePresence>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                        <div className="px-5 pb-5 pt-1 border-t border-white/5 space-y-4">
                          <p className="text-sm text-slate-300 leading-relaxed">{inv.description}</p>
                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-amber-400/60 mb-2">Patent Claims</p>
                            <ul className="space-y-1">
                              {inv.claims.map(c => (
                                <li key={c} className="flex items-start gap-2 text-xs text-slate-400">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                                  <span className="font-mono">{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {inv.standards.map(s => (
                              <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded border border-amber-500/20 text-amber-400/70">{s}</span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Cross-links ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold mb-2">CBSSD-CR closes the loop.</h2>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">The codebook fed these chains. Those chains routed the sifting. Every link is a receipt.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {CROSS_LINKS.map(cl => (
              <a key={cl.badge} href={cl.href}
                className="flex items-start gap-3 p-4 rounded-xl border hover:opacity-90 transition-all group"
                style={{ borderColor: `${cl.color}25`, background: `${cl.color}06` }}>
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${cl.color}12`, border: `1px solid ${cl.color}25` }}>
                  <Link2 className="h-4 w-4" style={{ color: cl.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-sm font-semibold text-slate-200 group-hover:text-white">{cl.label}</p>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: cl.color }}>{cl.badge}</span>
                  </div>
                  <p className="text-xs text-slate-500">{cl.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Filing Notice ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-xs font-mono uppercase tracking-widest text-amber-400/60 mb-2">USPTO Filing Packet · Application #56 · Filed 2026-08-01</p>
          <h2 className="text-2xl font-display font-bold mb-3">Patent Filing</h2>
          <div className="flex items-center justify-center gap-2 mb-3">
            <FileText className="h-4 w-4 text-amber-400" />
            <p className="text-sm font-semibold text-slate-300">Governed Codebook Derivation System</p>
          </div>
          <p className="text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
            Patent drawings and technical specifications are on file with the USPTO and held under
            Guardian Posse, LLC IP security. Contact us for partner-level access.
          </p>
          <p className="text-[10px] font-mono text-slate-400 mt-6">
            CBSDI-CR · CBSFT-CR · CBSCS-CR · CBSEC-CR · CBSVA-CR · CBSCP-CR · CBSGA-CR · CBSRV-CR · CBSGF-CR · CBSSD-CR
          </p>
        </div>
      </section>

      {/* ── Live sift demo ── */}
      <section className="py-16 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 mb-5">
            <Filter className="w-6 h-6 text-amber-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Live codebook sift</h2>
          <p className="text-sm text-slate-400 mb-6 max-w-lg mx-auto leading-relaxed">
            Build a governed 256-symbol codebook from a profile-only nuclear-safety simulation or a separately approved private corpus.
            Source bytes are never accepted in this form, shown in the result, or sent to telemetry or a hosted AI service.
          </p>
          <div className="mx-auto mb-6 max-w-xl rounded-xl border border-violet-500/25 bg-violet-500/5 p-4 text-left">
            <div className="flex items-center gap-2 text-sm font-semibold text-violet-200">
              <Lock className="h-4 w-4 text-violet-300" />
              Corpus custody mode
            </div>
            <label className="mt-3 block text-[11px] font-mono uppercase tracking-wider text-slate-400" htmlFor="cbs-approved-corpus">
              Approved corpus manifest
            </label>
            <select
              id="cbs-approved-corpus"
              value={selectedProfile}
              onChange={event => setSelectedProfile(event.target.value)}
              className="mt-1 w-full rounded-md border border-violet-400/25 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-violet-300"
            >
              <option value="profile-only">Profile-only simulation — no source bytes retained</option>
              {profiles.map(profile => (
                <option key={profile.corpusId} value={`${profile.profileId}@${profile.profileVersion}`}>
                  {profile.profileId} v{profile.profileVersion} · approved until {new Date(profile.expiresAt).toLocaleDateString()}
                </option>
              ))}
            </select>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {selectedProfile === "profile-only"
                ? "Profile-only uses a server-defined synthetic provenance profile. It is not an approved customer corpus."
                : "The Hub verifies the private manifest, retained-byte hash, approval, expiry, and retention policy before it issues receipts."}
            </p>
            {profilesStatus === "loading" && <p className="mt-2 text-[11px] font-mono text-slate-500">Loading approved manifests…</p>}
            {profilesStatus === "error" && <p className="mt-2 text-[11px] font-mono text-amber-300">Approved manifests are unavailable; profile-only mode remains available.</p>}
            {profilesStatus === "ready" && profiles.length === 0 && <p className="mt-2 text-[11px] font-mono text-slate-500">No approved corpus manifests are available to this signed-in operator.</p>}
          </div>
          {siftStatus === "idle" && (
            <button onClick={runSiftDemo}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm transition-all"
              style={{ background: "#f59e0b15", border: "1px solid #f59e0b40", color: "#f59e0b", boxShadow: "0 0 20px rgba(245,158,11,0.1)" }}>
              <Filter className="h-4 w-4" />
              {selectedProfile === "profile-only" ? "Sift profile-only simulation → CBSSD-CR" : "Sift approved corpus → CBSSD-CR"}
            </button>
          )}
          {siftStatus === "error" && (
            <div role="alert" className="mx-auto max-w-xl rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                <span className="text-sm font-semibold text-red-300">Codebook sift did not complete</span>
              </div>
              <p className="text-xs text-slate-400">{siftError}</p>
              <button onClick={runSiftDemo} className="mt-3 text-xs font-mono text-amber-400 hover:text-amber-300 transition-colors">
                Retry sift →
              </button>
            </div>
          )}
          {siftStatus === "loading" && (
            <div className="flex items-center justify-center gap-3 text-amber-400">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                <Activity className="h-5 w-5" />
              </motion.div>
              <span className="text-sm font-mono">Sifting domain corpus…</span>
            </div>
          )}
          {siftStatus === "done" && siftResult && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="text-left rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-4 w-4 text-amber-400" />
                <span className="text-sm font-semibold text-amber-300">Codebook created · CBSSD-CR issued</span>
              </div>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div><dt className="font-mono text-slate-500">CODEBOOK</dt><dd className="mt-0.5 font-mono text-slate-200">{siftResult.codebookId}</dd></div>
                <div><dt className="font-mono text-slate-500">SOURCE MODE</dt><dd className="mt-0.5 text-slate-200">{String(siftResult.corpusProfile.kind ?? "unknown")}</dd></div>
                <div><dt className="font-mono text-slate-500">MANIFEST</dt><dd className="mt-0.5 break-all font-mono text-slate-300">{String(siftResult.corpusProfile.corpusManifestHash ?? "not available")}</dd></div>
                <div><dt className="font-mono text-slate-500">CUSTODY</dt><dd className="mt-0.5 text-slate-300">{siftResult.artifact.custody}</dd></div>
              </dl>
              <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
                {siftResult.artifact.codebookMode} Source bytes and private storage locations are intentionally excluded from this result.
              </p>
               <button onClick={() => { setSiftStatus("idle"); setSiftResult(null); setSiftError(null); }}
                className="mt-3 text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">← Reset</button>
            </motion.div>
          )}
          <p className="text-[10px] font-mono text-slate-600 mt-8">
            CBSDI-CR · CBSFT-CR · CBSCS-CR · CBSEC-CR · CBSVA-CR · CBSCP-CR · CBSGA-CR · CBSRV-CR · CBSGF-CR · CBSSD-CR
            <br />GP-#1653–#1662 · Filed 2026-08-01 · Guardian Posse IP
          </p>
        </div>
      </section>
    </div>
  );
}
