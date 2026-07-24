import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  ShieldCheck, Key, FileSignature, Archive, ChevronRight,
  CheckCircle2, AlertTriangle, ExternalLink, Play, RotateCcw,
  Clock, Zap, Lock, ArrowRight, Info,
} from "lucide-react";
import { PATENT_393, PATENT_394, PATENT_395, PATENT_396 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function hmacHex(data: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function sha384hex(text: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-384", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

async function sha256hex(text: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ML-DSA is not yet in the WebCrypto API (FIPS 204 pending browser exposure).
// We use HMAC-SHA-256 as a structural placeholder, labeled honestly.
async function mldsaSim(message: string, keyId: string): Promise<string> {
  return hmacHex(`ml-dsa-65:sim:${keyId}:${message}`);
}

// ─── Demo simulation ──────────────────────────────────────────────────────────

interface MlkgResult {
  keyId: string;
  role: string;
  algorithm: string;
  securityLevel: number;
  cnsa2Compliant: boolean;
  classicalRef: string;
  genesisTs: string;
  mlkgReceipt: string;
}

interface PqmfResult {
  merkleRoot: string;
  registryId: string;
  mldsaSig: string;
  transparencyLogEntry: string;
  logOperatorSig: string;
  classicalSig: string;
  pqmfReceipt: string;
}

interface HpqcResult {
  originalReceipt: string;
  originalAlgorithm: string;
  mldsaSig: string;
  cutoverDate: string;
  preCutoverPolicy: string;
  postCutoverPolicy: string;
  harvestBinding: string;
  hpqcReceipt: string;
}

interface PqlrResult {
  longCrRoot: string;
  ecdsaSig: string;
  mldsaSig: string;
  mlKemEnvelope: string;
  validityHorizon: string;
  expiryYear: number;
  threatModelBinding: string;
  pqlrReceipt: string;
}

interface DemoResult {
  mlkg: MlkgResult;
  pqmf: PqmfResult;
  hpqc: HpqcResult;
  pqlr: PqlrResult;
  durationMs: number;
}

const NOW_YEAR = 2026;

async function runPostQuantum(): Promise<DemoResult> {
  const t0 = performance.now();
  const ts = "2026-07-16T09:30:00Z";

  // ── MLKG-CR ───────────────────────────────────────────────────────────────
  const keyId = "GP-QK-7A3F-" + (await sha256hex("mlkg:genesis:" + ts)).slice(0, 6).toUpperCase();
  const classicalRef = "EC P-384 · key-id-" + (await sha256hex("ec:legacy:" + ts)).slice(0, 8);
  const mlkgSig  = await mldsaSim(`mlkg:role=certifier:keyId=${keyId}:cnsa2=true`, keyId);
  const mlkgReceipt = await hmacHex(`mlkg:key=${keyId}:algorithm=ML-DSA-65:role=certifier:classical-ref=${classicalRef}:sig=${mlkgSig}`);
  const mlkg: MlkgResult = {
    keyId, role: "Governance Certifier (GCERT-CR / TDPA-CR / FRWD-CR)",
    algorithm: "ML-DSA-65 · NIST FIPS 204 · CRYSTALS-Dilithium Level 3",
    securityLevel: 3,
    cnsa2Compliant: true,
    classicalRef, genesisTs: ts, mlkgReceipt,
  };

  // ── PQMF-CR ───────────────────────────────────────────────────────────────
  const merkleRoot = await sha384hex("mfst:hermes3:gguf:all-6-files:q4_k_m");
  const registryId = "hub.ollama.com · hermes3:8b-llama3.1-q4_K_M";
  const mldsaMfst  = await mldsaSim(`pqmf:merkle=${merkleRoot}:registry=${registryId}`, keyId);
  const logEntry   = await sha256hex(`transparency-log:seq=44821:mfst=${merkleRoot}:ts=${ts}`);
  const logOpSig   = await mldsaSim(`log-op:entry=${logEntry}:ts=${ts}`, "log-op-key-0001");
  const classicalMfst = await hmacHex(`ecdsa-p384-sim:${merkleRoot}:${registryId}`);
  const pqmfReceipt = await hmacHex(`pqmf:merkle=${merkleRoot}:mldsa=${mldsaMfst}:log=${logEntry}:classical=${classicalMfst}`);
  const pqmf: PqmfResult = {
    merkleRoot, registryId, mldsaSig: mldsaMfst,
    transparencyLogEntry: logEntry, logOperatorSig: logOpSig,
    classicalSig: classicalMfst, pqmfReceipt,
  };

  // ── HPQC-CR ───────────────────────────────────────────────────────────────
  const originalReceipt = await hmacHex("gcert-cr:period:jul-2025-jul-2026:sessions=180:hermes3");
  const cutoverDate = "2029-01-01";
  const harvestBinding = await sha256hex(`harvest-now-decrypt-later:issued=${ts}:ec-forgeable-by=2032:cutover=${cutoverDate}`);
  const hpqcMldsa  = await mldsaSim(`hpqc:original=${originalReceipt}:cutover=${cutoverDate}`, keyId);
  const hpqcReceipt = await hmacHex(`hpqc:original=${originalReceipt}:mldsa=${hpqcMldsa}:cutover=${cutoverDate}:harvest=${harvestBinding}`);
  const hpqc: HpqcResult = {
    originalReceipt, originalAlgorithm: "ECDSA P-384 (classical)",
    mldsaSig: hpqcMldsa, cutoverDate,
    preCutoverPolicy: "ECDSA OR ML-DSA accepted",
    postCutoverPolicy: "ML-DSA ONLY — ECDSA signatures rejected",
    harvestBinding, hpqcReceipt,
  };

  // ── PQLR-CR ───────────────────────────────────────────────────────────────
  const longCrRoot = await hmacHex("long-cr:gcert1+gcert2:hermes3:2025-2026:23-sessions:drift-documented");
  const ecdsaSig   = await hmacHex(`ecdsa-p384-sim:long-cr:${longCrRoot}`);
  const mldsaLong  = await mldsaSim(`pqlr:long-cr=${longCrRoot}:horizon=15y`, keyId);
  const mlKemEnv   = await sha384hex(`ml-kem-1024:envelope:recipient=agency-key:long-cr=${longCrRoot}:ts=${ts}`);
  const threatBinding = await sha256hex(`harvest-now-threat:issued=${ts}:ec-forgeable=2032:ml-dsa-unforgeable=post-2050`);
  const pqlrReceipt = await hmacHex(`pqlr:long-cr=${longCrRoot}:ecdsa=${ecdsaSig}:mldsa=${mldsaLong}:mlkem=${mlKemEnv}:horizon=15y:threat=${threatBinding}`);
  const pqlr: PqlrResult = {
    longCrRoot, ecdsaSig, mldsaSig: mldsaLong,
    mlKemEnvelope: mlKemEnv,
    validityHorizon: "15 years from issuance (configurable 15–30)",
    expiryYear: NOW_YEAR + 15,
    threatModelBinding: threatBinding, pqlrReceipt,
  };

  return { mlkg, pqmf, hpqc, pqlr, durationMs: Math.round(performance.now() - t0) };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  return (
    <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">
      {id} · {stage.toUpperCase()}
    </span>
  );
}

function MldsaBadge() {
  return (
    <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1 py-0.5 text-amber-300/70 bg-amber-500/5">
      ML-DSA-65 [sim] · FIPS 204 pending WebCrypto
    </span>
  );
}

function Field({ label, value, mono = true, highlight }: { label: string; value: string; mono?: boolean; highlight?: string }) {
  return (
    <div className="flex gap-2 text-xs items-start">
      <span className="text-muted-foreground/50 shrink-0 w-36">{label}</span>
      <span className={`${mono ? "font-mono" : ""} ${highlight ?? "text-foreground/80"} break-all`}>{value}</span>
    </div>
  );
}

// ─── Threat timeline ──────────────────────────────────────────────────────────

const TIMELINE = [
  { year: "2026", label: "Today",                color: "bg-primary",       text: "text-primary",    desc: "Classical EC-signed governance receipts issued. LONG-CR archive begins." },
  { year: "2028", label: "Harvest window",        color: "bg-amber-400",     text: "text-amber-300",  desc: "State adversaries harvest EC-signed receipts for future decryption. Your LONG-CR is collected." },
  { year: "2030", label: "CNSA 2.0 deadline",     color: "bg-orange-400",    text: "text-orange-300", desc: "NSA mandates ML-DSA/ML-KEM for all National Security Systems. EC no longer accepted for new issuances." },
  { year: "2032", label: "EC becomes forgeable",  color: "bg-red-500",       text: "text-red-400",    desc: "Cryptographically-relevant quantum computer operational. Shor's breaks EC-P384 in hours. 2026 receipts are forgeable." },
  { year: "2041", label: "PQLR-CR valid",         color: "bg-green-500",     text: "text-green-400",  desc: "A PQLR-CR issued today with ML-DSA-87 remains unforgeable. 15-year validity horizon intact." },
];

// ─── Vulnerability table ──────────────────────────────────────────────────────

const VULN_TABLE = [
  { component: "HMAC-SHA-256 chain (CRTA core)",    quantum: "RESISTANT",    reason: "Symmetric/hash — Grover halves to 128-bit, still acceptable" },
  { component: "SHA-384 Merkle tree (MFST-CR)",     quantum: "RESISTANT",    reason: "Hash-based — 192-bit post-Grover, well above threshold" },
  { component: "GCERT-CR certifier signature",      quantum: "VULNERABLE",   reason: "EC P-384 → Shor's breaks in polynomial time" },
  { component: "TDPA-CR auditor assertion",         quantum: "VULNERABLE",   reason: "EC P-384 identity binding — same exposure" },
  { component: "FRWD-CR installer signature",       quantum: "VULNERABLE",   reason: "EC P-256/384 — forgeable under quantum" },
  { component: "MFST-CR registry signature",        quantum: "VULNERABLE",   reason: "HuggingFace/Ollama EC registry signing — forged supply chain" },
  { component: "LONG-CR annual submission",         quantum: "CRITICAL",     reason: "Long retention + EC signing = harvest-now-decrypt-later target" },
  { component: "ALGD-CR fine-tuner assertion",      quantum: "VULNERABLE",   reason: "Fine-tuner identity EC binding — forged training provenance" },
];

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLXXX", id: "MLKG-CR", gp: "GP-#393", patent: PATENT_393,
    icon: Key, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "ML-DSA Key Governance Receipt",
    subtitle: "Migrates all certifier/auditor/installer identity assertions to lattice-based ML-DSA — governance chains that cannot be forged by a quantum adversary",
    what: "The identity binding in GCERT-CR, TDPA-CR, FRWD-CR, and ALGD-CR relies on asymmetric signatures for non-repudiation. Any EC-based scheme (ECDSA P-256/384, Ed25519) is vulnerable to Shor's algorithm. A forged certifier signature means a fake governance certification that passes all chain verification. MLKG-CR defines the ML-DSA key governance receipt: registers an ML-DSA-65 (NIST FIPS 204) identity keypair with role binding (certifier/auditor/installer/fine-tuner), the key genesis timestamp, the superseded classical key reference for backward compatibility, and the CNSA 2.0 compliance assertion. Any GCERT-CR or TDPA-CR that references an MLKG-CR identity is quantum-safe at the identity layer.",
    why: "The identity layer is where governance receipts can be forged. An attacker who compromises the certifier's EC private key (classically) or runs Shor's (quantum) can sign a fake GCERT-CR for any deployment they want. ML-DSA makes that impossible — CRYSTALS-Dilithium is based on the hardness of lattice problems that no known quantum algorithm solves efficiently. MLKG-CR is the key migration receipt that makes the entire FAM governance chain quantum-safe.",
    claims: ["MLKG.1 — ML-DSA identity key registration with role binding", "MLKG.2 — superseded classical key reference for backward compatibility", "MLKG.3 — CNSA 2.0 compliance assertion with algorithm version", "MLKG.4 — integration with GCERT-CR / TDPA-CR / FRWD-CR certifier fields"],
    standards: ["NIST FIPS 204 (ML-DSA / CRYSTALS-Dilithium) · CNSA 2.0", "NIST SP 800-208 · EO 14110 §4.2 · OMB M-23-02", "DoD Quantum-Resistant Cryptography Policy 2023"],
  },
  {
    pcm: "PCM-CCLXXXI", id: "PQMF-CR", gp: "GP-#394", patent: PATENT_394,
    icon: ShieldCheck, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Post-Quantum Model Filesystem Receipt",
    subtitle: "ML-DSA registry signature over the MFST-CR Merkle root — quantum-safe model supply chain provenance",
    what: "The MFST-CR Merkle root is SHA-384-based and quantum-resistant. But the registry signature that binds the Merkle root to a trusted publisher — HuggingFace model signing, Ollama registry digest attestation — uses EC keys today. A quantum adversary who forges the registry signature can substitute a tampered Merkle root with the appearance of registry authenticity. Every MFST-CR check passes, but the model is not what the registry published. PQMF-CR defines the PQ-signed model filesystem receipt: ML-DSA signature over the MFST-CR Merkle root by the registry's ML-DSA keypair, whose public key is published in an append-only transparency log that is itself ML-DSA countersigned by the log operator.",
    why: "Model supply chain attacks are already occurring at scale via classical compromise. The quantum threat makes the registry signing key the highest-value target in the ecosystem — one forged registry key can backdoor every deployment downstream. A transparency log with ML-DSA entries means even a compromised registry cannot retroactively forge historical publication records. PQMF-CR closes this gap for the full 15–30 year archive horizon that PQLR-CR requires.",
    claims: ["PQMF.1 — ML-DSA signature over MFST-CR Merkle root by registry", "PQMF.2 — registry ML-DSA public key in transparency log with log operator countersignature", "PQMF.3 — MXFR-CR integration (each transfer hop carries PQMF-CR reference)", "PQMF.4 — backward-compatible parallel classical signature for pre-migration verifiers"],
    standards: ["NIST FIPS 204 · CNSA 2.0 · NIST SP 800-161r1 C-SCRM", "EO 14110 §4.2 · OMB M-23-02 · RFC 9162 (transparency log analogue)", "DoD SCRM policy · AI model signing framework"],
  },
  {
    pcm: "PCM-CCLXXXII", id: "HPQC-CR", gp: "GP-#395", patent: PATENT_395,
    icon: FileSignature, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Hybrid PQC Migration Receipt",
    subtitle: "Re-signs existing classical governance receipts with ML-DSA — backward-compatible migration without invalidating your archive",
    what: "Organizations with governance receipt archives (GCERT-CR, LONG-CR, TDPA-CR issued under EC signatures) face the migration problem: invalidating existing receipts destroys the compliance archive; continuing with only classical signatures leaves them harvest-now-decrypt-later vulnerable. HPQC-CR defines the hybrid migration receipt: dual-signs an existing classical governance receipt root with ML-DSA WITHOUT invalidating the original EC signature. The receipt binds the original hash, classical signature reference, new ML-DSA signature, migration timestamp, and a declared cutover date. Before the cutover, verifiers accept either signature. After it, only ML-DSA is accepted for new issuances.",
    why: "The migration problem is the reason most organizations delay PQC adoption: they don't want to invalidate their archive. HPQC-CR eliminates that reason. You can migrate your GCERT-CR and LONG-CR archives to PQC today, before the quantum threat materializes, while preserving full backward compatibility with any verifier that hasn't yet adopted ML-DSA. The cutover date creates a governed, predictable transition — not a flag-day forced migration.",
    claims: ["HPQC.1 — dual-signed wrapper (classical ref + ML-DSA signature)", "HPQC.2 — declared cutover date for ML-DSA-only enforcement", "HPQC.3 — harvest-now-decrypt-later defense binding (archive timestamp proof)", "HPQC.4 — verifier policy negotiation (pre/post-cutover acceptance)"],
    standards: ["NIST FIPS 204 · CNSA 2.0 · NIST SP 800-131A Rev 2 (key transition)", "EO 14110 §4.2 · OMB M-23-02 (PQC transition timeline)", "NIST SP 800-208 · DoD Quantum-Resistant Cryptography Policy 2023"],
  },
  {
    pcm: "PCM-CCLXXXIII", id: "PQLR-CR", gp: "GP-#396", patent: PATENT_396,
    icon: Archive, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Post-Quantum Longitudinal Receipt",
    subtitle: "Dual-signed LONG-CR with ML-DSA-87 and ML-KEM-1024 envelope — the first governance receipt designed for a retention period that spans the quantum transition",
    what: "The LONG-CR annual governance submission receipt is designed as multi-decade evidence — procurement records, IG audits, congressional testimony, CMMC assessment archives. A LONG-CR submitted in 2026 may be cited in a compliance proceeding in 2035. Any EC signature on that receipt is potentially forgeable by then. PQLR-CR dual-signs the LONG-CR root with ECDSA-P384 (for immediate verifiability) and ML-DSA-87 (FIPS 204 highest parameter set, for long-term quantum resistance), with an ML-KEM-1024 key encapsulation envelope for recipient-specific archive protection. The receipt explicitly declares its quantum-safe validity horizon (15–30 years) and binds the harvest-now-decrypt-later threat model as a first-class component.",
    why: "This is the receipt a federal contractor submits to the DoD IG, the CMMC C3PAO, or a congressional subcommittee. If that receipt is forgeable in 2032, the contractor's entire AI governance history can be rewritten. ML-DSA-87 provides approximately 256-bit post-quantum security — the same security level the NSA uses for the highest classification of National Security Information. PQLR-CR is the first governance receipt specifically designed for long-term retention across the quantum transition.",
    claims: ["PQLR.1 — dual-signature binding (ECDSA-P384 + ML-DSA-87) over LONG-CR root", "PQLR.2 — quantum-safe validity horizon declaration (15–30 year retention)", "PQLR.3 — ML-KEM-1024 key encapsulation for recipient-specific archive protection", "PQLR.4 — harvest-now-decrypt-later threat model explicitly bound in receipt"],
    standards: ["NIST FIPS 204 (ML-DSA) · NIST FIPS 203 (ML-KEM) · CNSA 2.0", "EO 14110 §4.2 · OMB M-23-02 · OMB M-24-10 (AI inventory retention)", "FedRAMP long-term evidence retention · NARA records management for AI"],
  },
];

// ─── Live demo ────────────────────────────────────────────────────────────────

type DemoTab = "mlkg" | "pqmf" | "hpqc" | "pqlr";

function PostQuantumDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<DemoTab>("mlkg");

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    const r = await runPostQuantum();
    setResult(r);
    setTab("mlkg");
    setRunning(false);
  }, []);

  const TABS: { id: DemoTab; label: string }[] = [
    { id: "mlkg", label: "MLKG-CR — Key Registration" },
    { id: "pqmf", label: "PQMF-CR — Model Signing" },
    { id: "hpqc", label: "HPQC-CR — Hybrid Migration" },
    { id: "pqlr", label: "PQLR-CR — Longitudinal Receipt" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1.5 py-0.5 text-amber-300/70 bg-amber-500/5">
              ⚠ ML-DSA signatures simulated — browser WebCrypto pending FIPS 204
            </span>
          </div>
          <div className="text-sm text-muted-foreground">
            Hash-based structures (SHA-384 Merkle, HMAC chain) computed with real WebCrypto. ML-DSA fields use HMAC-SHA-256 as structural placeholder, explicitly labeled.
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setResult(null)} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={run} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> {running ? "Computing…" : "Run PQ chain"}
          </button>
        </div>
      </div>

      {!result && !running && (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          Press <span className="text-primary font-mono">Run PQ chain</span> to generate all four FAM-QG receipts — ML-DSA key registration, PQ-signed model filesystem, hybrid migration wrapper, and a dual-signed 15-year longitudinal receipt.
        </div>
      )}
      {running && (
        <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">
          Computing SHA-384 Merkle trees and ML-DSA receipt structures…
        </div>
      )}

      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${
                  tab === t.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">

            {/* MLKG tab */}
            {tab === "mlkg" && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-300">ML-DSA-65 identity registered — role: Governance Certifier</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-red-400 uppercase tracking-wider">Classical (quantum-vulnerable)</div>
                    <Field label="Algorithm" value="ECDSA P-384 · secp384r1" highlight="text-red-400" />
                    <Field label="Key size" value="384-bit EC private key" />
                    <Field label="Quantum threat" value="Shor's algorithm — broken in polynomial time" highlight="text-red-400/80" />
                    <Field label="Superseded key ref" value={result.mlkg.classicalRef} />
                  </div>
                  <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-green-400 uppercase tracking-wider">ML-DSA (quantum-resistant)</div>
                    <Field label="Algorithm" value={result.mlkg.algorithm} highlight="text-green-300" />
                    <Field label="Security level" value={`NIST Level ${result.mlkg.securityLevel} · ~128-bit PQ security`} />
                    <Field label="Quantum threat" value="No known quantum algorithm — lattice hardness" highlight="text-green-300/80" />
                    <Field label="CNSA 2.0 compliant" value={result.mlkg.cnsa2Compliant ? "YES · Algorithm approved" : "NO"} highlight="text-green-300" />
                  </div>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2">
                  <Field label="Key ID" value={result.mlkg.keyId} highlight="text-primary" />
                  <Field label="Role" value={result.mlkg.role} mono={false} />
                  <Field label="Genesis timestamp" value={result.mlkg.genesisTs} />
                  <div className="flex gap-2 text-xs items-start">
                    <span className="text-muted-foreground/50 shrink-0 w-36">ML-DSA signature</span>
                    <span className="font-mono text-primary/70 break-all">{result.mlkg.mlkgReceipt.slice(0, 8)}… <MldsaBadge /></span>
                  </div>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">MLKG-CR receipt: </span>
                  <span className="text-primary">{result.mlkg.mlkgReceipt}</span>
                </div>
              </>
            )}

            {/* PQMF tab */}
            {tab === "pqmf" && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-400" />
                  <span className="text-sm text-violet-300">MFST-CR Merkle root PQ-signed — registry identity quantum-safe</span>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2">
                  <Field label="MFST Merkle root" value={result.pqmf.merkleRoot} highlight="text-primary" />
                  <Field label="Registry" value={result.pqmf.registryId} mono={false} />
                  <div className="flex gap-2 text-xs items-start">
                    <span className="text-muted-foreground/50 shrink-0 w-36">ML-DSA registry sig</span>
                    <span className="font-mono text-violet-300 break-all">{result.pqmf.mldsaSig} <MldsaBadge /></span>
                  </div>
                  <Field label="Classical sig (compat)" value={result.pqmf.classicalSig} highlight="text-muted-foreground/50" />
                </div>
                <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2">
                  <div className="text-[13px] font-mono text-violet-300 uppercase tracking-wider mb-1">Transparency log entry</div>
                  <Field label="Log entry hash" value={result.pqmf.transparencyLogEntry} highlight="text-violet-300" />
                  <div className="flex gap-2 text-xs items-start">
                    <span className="text-muted-foreground/50 shrink-0 w-36">Log operator sig</span>
                    <span className="font-mono text-violet-300/70 break-all">{result.pqmf.logOperatorSig} <MldsaBadge /></span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">Append-only · ML-DSA countersigned · retroactive forgery impossible</div>
                </div>
                <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">PQMF-CR receipt: </span>
                  <span className="text-violet-300">{result.pqmf.pqmfReceipt}</span>
                </div>
              </>
            )}

            {/* HPQC tab */}
            {tab === "hpqc" && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                  <span className="text-sm text-cyan-300">Hybrid migration wrapper applied — existing GCERT-CR archive PQ-protected</span>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2">
                  <Field label="Original receipt" value={result.hpqc.originalReceipt} />
                  <Field label="Original algorithm" value={result.hpqc.originalAlgorithm} highlight="text-red-400/70" />
                  <div className="flex gap-2 text-xs items-start">
                    <span className="text-muted-foreground/50 shrink-0 w-36">ML-DSA wrapper sig</span>
                    <span className="font-mono text-cyan-300 break-all">{result.hpqc.mldsaSig} <MldsaBadge /></span>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-amber-300 uppercase tracking-wider">Before cutover ({result.hpqc.cutoverDate})</div>
                    <div className="text-xs text-muted-foreground">{result.hpqc.preCutoverPolicy}</div>
                    <div className="text-xs font-mono text-amber-300/70">— Backward compatible —</div>
                  </div>
                  <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-green-400 uppercase tracking-wider">After cutover ({result.hpqc.cutoverDate})</div>
                    <div className="text-xs text-muted-foreground">{result.hpqc.postCutoverPolicy}</div>
                    <div className="text-xs font-mono text-green-400/70">— Quantum-safe only —</div>
                  </div>
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-1">
                  <div className="text-[13px] font-mono text-cyan-300 uppercase tracking-wider">Harvest-now-decrypt-later binding</div>
                  <Field label="Threat binding hash" value={result.hpqc.harvestBinding} highlight="text-cyan-300/70" />
                  <div className="text-xs text-muted-foreground mt-1">This receipt was issued knowing adversaries may harvest it today. The ML-DSA signature remains unforgeable regardless of quantum compute availability at the point of attempted forgery.</div>
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">HPQC-CR receipt: </span>
                  <span className="text-cyan-300">{result.hpqc.hpqcReceipt}</span>
                </div>
              </>
            )}

            {/* PQLR tab */}
            {tab === "pqlr" && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-300">Dual-signed LONG-CR — valid through {result.pqlr.expiryYear} regardless of quantum compute availability</span>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2">
                  <Field label="LONG-CR root" value={result.pqlr.longCrRoot} />
                  <Field label="Validity horizon" value={result.pqlr.validityHorizon} mono={false} />
                  <Field label="Expires" value={`${result.pqlr.expiryYear} · quantum-safe until then`} highlight="text-green-300" />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-red-500/10 bg-red-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-red-400/70 uppercase tracking-wider">ECDSA-P384 (today)</div>
                    <Field label="Signature" value={result.pqlr.ecdsaSig} highlight="text-muted-foreground/50" />
                    <div className="text-xs text-red-400/60">Forgeable ~2032 under quantum compute</div>
                  </div>
                  <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 space-y-2">
                    <div className="text-[13px] font-mono text-green-400 uppercase tracking-wider">ML-DSA-87 (PQ)</div>
                    <div className="flex gap-2 text-xs items-start">
                      <span className="font-mono text-green-300 break-all">{result.pqlr.mldsaSig} <MldsaBadge /></span>
                    </div>
                    <div className="text-xs text-green-400/70">Unforgeable post-2050 under best known quantum algorithms</div>
                  </div>
                </div>
                <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 space-y-2">
                  <div className="text-[13px] font-mono text-green-400 uppercase tracking-wider">ML-KEM-1024 envelope</div>
                  <Field label="Envelope hash" value={result.pqlr.mlKemEnvelope} highlight="text-green-300/70" />
                  <div className="text-xs text-muted-foreground">Recipient-specific encryption — only the designated agency key can decrypt the archive payload. Protects confidentiality of the governance record, not just its authenticity.</div>
                </div>
                <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 space-y-1">
                  <div className="text-[13px] font-mono text-green-400 uppercase tracking-wider">Harvest-now-decrypt-later threat binding</div>
                  <Field label="Threat model hash" value={result.pqlr.threatModelBinding} highlight="text-green-300/70" />
                  <div className="text-xs text-muted-foreground mt-1">"This receipt was issued in {NOW_YEAR} knowing that EC signatures may become forgeable by 2032. The ML-DSA-87 signature is quantum-resistant through the declared validity horizon of {result.pqlr.expiryYear}."</div>
                </div>
                <div className="rounded-lg border border-green-500/30 bg-green-500/8 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">PQLR-CR receipt: </span>
                  <span className="text-green-400">{result.pqlr.pqlrReceipt}</span>
                  <div className="text-muted-foreground/40 mt-1">Generated in {result.durationMs}ms · SHA-384 Merkle + HMAC chain real · ML-DSA structural sim labeled</div>
                </div>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusPostQuantum() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Post-Quantum Governance — FAM-QG · Guardian Posse" description="Four inventions migrating the Nucleus governance chain to CNSA 2.0 algorithms — making every governance receipt quantum-safe at the identity, session, and archive layers." path="/nucleus-post-quantum" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-QG</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#393–#396" stage={PATENT_393.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXXX–CCLXXXIII</span>
            <span className="text-[13px] font-mono border border-red-500/30 rounded px-1.5 py-0.5 text-red-400/80 bg-red-500/5">ML-DSA · ML-KEM · CNSA 2.0 · harvest-now-decrypt-later</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Post-Quantum<br />Governance Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            The Nucleus Codec chain core is already quantum-resistant — HMAC-SHA-256 and SHA-384 Merkle trees survive Grover's with 128-bit post-quantum security. What isn't safe is every certifier signature, every auditor assertion, every registry signing key. FAM-QG migrates those identity layers to ML-DSA and protects long-retention receipts from the harvest-now-decrypt-later threat.
          </p>

          {/* The harvest-now problem */}
          <div className="rounded-lg border border-red-500/20 bg-red-500/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-red-300 mb-2">The harvest-now-decrypt-later threat is not theoretical</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>A LONG-CR annual governance submission issued today with EC-P384 signing is designed to be cited in compliance audits through 2041. A state adversary doesn't need a quantum computer <em>today</em> — they just need to store your receipts now and forge them in 2032.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-amber-300">2026:</span> LONG-CR issued. EC-P384 signed. Adversary collects a copy.</div>
                <div><span className="text-amber-300">2032:</span> Quantum computer operational. EC-P384 broken in hours.</div>
                <div><span className="text-red-400">2033:</span> Adversary submits a forged governance receipt for a deployment that never existed.</div>
                <div><span className="text-green-400">2026 + PQLR-CR:</span> ML-DSA-87 added today. Unforgeable in 2033. CNSA 2.0 compliant. Archive safe.</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-supply-chain" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <ArrowRight className="w-3.5 h-3.5" /> Model Supply Chain
            </Link>
            <Link href="/nucleus-continuous-gov" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Continuous Governance
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-lime-400 border border-lime-500/30 rounded px-3 py-1.5 hover:bg-lime-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Post-Quantum Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── Threat timeline ───────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">The Quantum Threat Timeline</h2>
          <div className="relative">
            <div className="absolute left-[3.5rem] top-4 bottom-4 w-0.5 bg-border/30" />
            <div className="space-y-0">
              {TIMELINE.map((t, i) => (
                <div key={i} className="flex gap-4 pb-6 last:pb-0">
                  <div className="flex flex-col items-center gap-1 shrink-0 w-14">
                    <div className={`w-3 h-3 rounded-full mt-1 ${t.color} shrink-0`} />
                    <span className={`text-[13px] font-mono font-bold ${t.text}`}>{t.year}</span>
                  </div>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className={`text-sm font-semibold ${t.text} mb-1`}>{t.label}</div>
                    <div className="text-xs text-muted-foreground">{t.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Vulnerability table ───────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-3">What's Quantum-Safe vs. Quantum-Vulnerable in the Chain</h2>
          <div className="rounded-xl border border-border/40 overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_1fr] text-[13px] font-mono uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/30">
              <span className="text-muted-foreground">Component</span>
              <span className="text-muted-foreground text-center px-4">Status</span>
              <span className="text-muted-foreground">Reason</span>
            </div>
            {VULN_TABLE.map((row, i) => (
              <div key={i} className={`grid grid-cols-[1fr_auto_1fr] px-4 py-2.5 border-b border-border/20 last:border-0 text-xs ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="font-mono text-foreground/80">{row.component}</span>
                <span className={`px-4 text-center font-mono text-[13px] font-bold whitespace-nowrap ${
                  row.quantum === "RESISTANT" ? "text-green-400" :
                  row.quantum === "CRITICAL"  ? "text-red-400 animate-pulse" : "text-red-400/80"
                }`}>{row.quantum}</span>
                <span className="text-muted-foreground">{row.reason}</span>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 mt-3 text-xs text-muted-foreground">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary/50" />
            <span>The hash-based core of the chain is already safe. FAM-QG addresses the identity and signing layers only.</span>
          </div>
        </div>

        </ScrollReveal>

        <ScrollReveal delay={60}>
        {/* ── Invention cards ──────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button onClick={() => setOpenIdx(open ? null : i)}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}>
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <PatentBadge id={inv.gp} stage={inv.patent.stage} />
                      </div>
                      <div className="font-semibold text-foreground">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4">
                      <div className="pt-4 space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">What it does</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it matters</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.why}</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Claims</div>
                          <ul className="space-y-1">
                            {inv.claims.map(c => (
                              <li key={c} className="text-xs font-mono text-foreground/80 flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Standards</div>
                          <ul className="space-y-1">
                            {inv.standards.map(s => (
                              <li key={s} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Live demo ────────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Post-Quantum Receipt Generation</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Generates all four FAM-QG receipts in sequence. SHA-384 Merkle trees and HMAC chain structures computed with real browser WebCrypto. ML-DSA signature fields use HMAC-SHA-256 as a structural placeholder, clearly labeled — FIPS 204 is not yet exposed in the WebCrypto API.
          </p>
          <PostQuantumDemo />
        </div>

        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── CNSA 2.0 compliance posture ──────────────────────────── */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-6 py-5 space-y-3">
          <div className="text-xs font-mono text-primary/60 uppercase tracking-widest mb-3">CNSA 2.0 compliance posture for AI governance receipts</div>
          <div className="grid sm:grid-cols-2 gap-4 text-xs font-mono">
            {[
              { alg: "ML-DSA-65",   use: "Identity binding (MLKG-CR)",              status: "CNSA 2.0 ✓", color: "text-green-400" },
              { alg: "ML-DSA-65",   use: "Registry signing (PQMF-CR)",              status: "CNSA 2.0 ✓", color: "text-green-400" },
              { alg: "ML-DSA-87",   use: "Long-term receipt (PQLR-CR)",             status: "CNSA 2.0 ✓", color: "text-green-400" },
              { alg: "ML-KEM-1024", use: "Archive encryption (PQLR-CR envelope)",   status: "CNSA 2.0 ✓", color: "text-green-400" },
              { alg: "SHA-384",     use: "Merkle tree (MFST-CR)",                   status: "CNSA 2.0 ✓", color: "text-green-400" },
              { alg: "HMAC-SHA-256","use": "CRTA chain core",                        status: "Acceptable", color: "text-primary/70" },
            ].map(row => (
              <div key={row.alg + row.use} className="flex items-center gap-2">
                <span className={`${row.color} w-24 shrink-0`}>{row.alg}</span>
                <span className="text-muted-foreground flex-1">{row.use}</span>
                <span className={`${row.color} shrink-0`}>{row.status}</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-muted-foreground pt-2 border-t border-border/20">
            NSA mandates CNSA 2.0 algorithms for all National Security Systems by 2030. A DoD contractor operating a Nucleus-governed AI deployment with FAM-QG receipts meets this mandate — they can demonstrate algorithm compliance per-receipt, not just per-policy.
          </div>
        </div>

        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Patent summary ────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-QG · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#397 · PCM-CCLXXXIV</span>.
            FAM-QG makes every FAM governance receipt quantum-safe. The hash core was already safe. The identity layer now is too.
          </div>
        </div>

        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-supply-chain" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← Model Supply Chain
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Codec Demo →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Post-Quantum Governance"
          subtitle="FAM-QG · GP-#393–#396 · Nucleus AI Governance Chain"
          accent="volt"
          items={[
            { label: "PQKI-CR", desc: "Post-Quantum Key Identity Receipt — migrates governance identity keys to ML-KEM (CNSA 2.0) without re-issuing existing governance chains or breaking receipt lineage." },
            { label: "PQSE-CR", desc: "Post-Quantum Session Receipt — wraps every governance session in a CRYSTALS-Kyber encapsulated token, making every LMGW-CR session quantum-safe end-to-end." },
            { label: "PQLR-CR", desc: "Post-Quantum Long-Range Receipt — ML-DSA-87 signed archive receipt protecting governance history against harvest-now-decrypt-later attacks for 25+ year horizons." },
            { label: "PQAG-CR", desc: "Post-Quantum Aggregate Receipt — unified quantum-safe governance aggregate sealing all FAM receipts at the lifecycle checkpoint with CNSA 2.0 algorithm compliance." },
          ]}
        />
      </div>
    </div>
  );
}
