import { Header } from "@/components/Header";
import { CheckCircle, Clock, AlertTriangle, ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";

type AlgStatus = "active" | "dormant" | "planned" | "not-applicable";

interface AlgEntry {
  id: string;
  fipsRef: string;
  cnsaRef: string;
  algorithm: string;
  purpose: string;
  primitiveDetail: string;
  status: AlgStatus;
  activatedBy: string;
  crtaChains: string[];
  honestNote: string;
}

const ALGORITHMS: AlgEntry[] = [
  {
    id: "SHA-256",
    fipsRef: "FIPS 180-4",
    cnsaRef: "CNSA 2.0 §4.2 (approved hash)",
    algorithm: "SHA-256",
    purpose: "CRTA chain integrity / audit anchors",
    primitiveDetail: "Used in all CRTA chain roots and HMAC variants. 128-bit classical security; approved under CNSA 2.0 for non-PQC use today.",
    status: "active",
    activatedBy: "Always active (no key required)",
    crtaChains: ["VCG TGR chain", "VeriGate edge gate", "NeurPac codec chain", "Enclave boot chain", "Inference ICR root"],
    honestNote: "SHA-256 is not post-quantum for collision resistance below 256 bits, but remains CNSA 2.0 compliant for digital signatures and MACs.",
  },
  {
    id: "HMAC-SHA-256",
    fipsRef: "FIPS 198-1",
    cnsaRef: "CNSA 2.0 §4.2",
    algorithm: "HMAC-SHA-256",
    purpose: "Keyed CRTA chain tags (all PCM receipt families)",
    primitiveDetail: "Provides 128-bit symmetric security. Keyed construction resists quantum Grover attack to 64-bit (halved) — adequate for current threat, not long-lived archives.",
    status: "active",
    activatedBy: "Per-chain key (VCG_RECEIPT_KEY, ICB_RECEIPT_KEY, NEURPAC_TELEMETRY_HMAC_KEY, etc.)",
    crtaChains: ["VCG TGR chain", "Inference ICB chain", "NeurPac CRTA", "HACR hash-agile chain"],
    honestNote: "Dormant-until-keyed per chain. Chains without a configured key produce SHA-256 roots only (no keyed HMAC tag).",
  },
  {
    id: "HMAC-SHA-384",
    fipsRef: "FIPS 198-1 + FIPS 180-4",
    cnsaRef: "CNSA 2.0 §4.1 (preferred hash ≥384-bit)",
    algorithm: "HMAC-SHA-384 / HMAC-SHA-512",
    purpose: "Hash-agile CRTA migration (HACR, PCM-XL)",
    primitiveDetail: "HACR (PCM-XL, GP-#60) adds hash-agility so any CRTA chain can migrate from SHA-256 to SHA-384/512 without breaking existing receipts. Auto-detected from per-record algorithm field.",
    status: "dormant",
    activatedBy: "Set AUDIT_HMAC_ALG=sha384 (or sha512). Per-record auto-detect in audit-integrity.ts is live.",
    crtaChains: ["Audit integrity chain (AUDIT_HMAC_ALG env)", "Any HACR-enabled receipt family"],
    honestNote: "SHA-384 preferred by CNSA 2.0 for long-lived archives (≥2030 target). SHA-256 chains are not retroactively upgraded — new receipts only.",
  },
  {
    id: "ML-DSA-65",
    fipsRef: "FIPS 204 (ML-DSA, Aug 2024)",
    cnsaRef: "CNSA 2.0 §3.2 — primary digital signature algorithm",
    algorithm: "ML-DSA-65 (Dilithium variant)",
    purpose: "PQC signature tier over CRTA tags",
    primitiveDetail: "Lattice-based digital signature (CRYSTALS-Dilithium NIST Level 3). Resists both classical and quantum adversaries. Applied by PCM-LXV PQCB (compliance bundles) and PCM-CVI QSR (per-tag signing). Public key: ~1952 bytes, signature: ~3293 bytes.",
    status: "dormant",
    activatedBy: "PQCB: set PQCB_SECRET_KEY + PQCB_PUBLIC_KEY. QSR: set QSR_SECRET_KEY + QSR_PUBLIC_KEY. Generate via /keygen endpoints.",
    crtaChains: ["PCM-LXV PQCB (compliance bundle seal)", "PCM-CVI QSR (per CRTA tag signing)"],
    honestNote: "Implementation uses @noble/post-quantum (pure JS, no native deps). Not CMVP-validated — no FIPS 140-3 cert. Dormant-until-keyed, non-FIPS mode.",
  },
  {
    id: "ML-KEM-768",
    fipsRef: "FIPS 203 (ML-KEM, Aug 2024)",
    cnsaRef: "CNSA 2.0 §3.1 — key establishment",
    algorithm: "ML-KEM-768 (Kyber-768)",
    purpose: "PQC key encapsulation for RTOS channel keying",
    primitiveDetail: "CRYSTALS-Kyber NIST Level 3. Used in PCM-LXVIII RPKER (RTOS PQC Key-Encapsulation Receipt) for forward-secure RTOS channel key negotiation. Not used for CRTA tags — KEM establishes keys, signatures bind receipts.",
    status: "dormant",
    activatedBy: "RTOS PQC channel activation (RPKER route — /api/rtos-pqc-kem). Requires RTOS endpoint configured.",
    crtaChains: ["PCM-LXVIII RPKER (RTOS task-bound KEM receipt)"],
    honestNote: "KEM does not sign CRTA tags — it establishes session keys. ML-DSA (not ML-KEM) is the signature primitive for receipt integrity.",
  },
  {
    id: "SLH-DSA",
    fipsRef: "FIPS 205 (SLH-DSA, Aug 2024)",
    cnsaRef: "CNSA 2.0 §3.2 — stateless hash-based signature (alternative)",
    algorithm: "SLH-DSA (SPHINCS+)",
    purpose: "Stateless hash-based signatures for high-assurance archives",
    primitiveDetail: "Hash-based signature — security relies only on SHA-256/SHA-512, no lattice assumptions. Larger signatures (~8–50 KB) but no state-management risk. Considered for long-lived compliance archive signing (10+ year retention).",
    status: "planned",
    activatedBy: "Not yet wired. Roadmap item for long-lived audit archive signing (FIPS 205 finalized Aug 2024).",
    crtaChains: ["Planned: long-lived archive seal for legal/nuclear compliance receipts"],
    honestNote: "No implementation exists yet. Roadmap only — not a capability claim.",
  },
  {
    id: "AES-256-GCM",
    fipsRef: "FIPS 197 + SP 800-38D",
    cnsaRef: "CNSA 2.0 §4.3 — symmetric encryption",
    algorithm: "AES-256-GCM",
    purpose: "Symmetric encryption of sensitive fields at rest",
    primitiveDetail: "256-bit key length is CNSA 2.0 compliant. Grover's algorithm halves effective security to 128 bits — sufficient for all foreseeable threats. Used in enclave telemetry key material protection.",
    status: "not-applicable",
    activatedBy: "Database-level (field-level encryption roadmap). Enclave uses Node.js crypto AES-256-GCM where field encryption is configured.",
    crtaChains: ["Not a CRTA chain primitive — symmetric encryption of stored payloads"],
    honestNote: "CRTA chains use HMAC + ML-DSA for integrity, not AES. AES-256-GCM applies to confidentiality of stored payloads, not to receipt chain binding.",
  },
];

const STATUS_CONFIG: Record<AlgStatus, { label: string; color: string; border: string; bg: string; Icon: typeof CheckCircle }> = {
  active:         { label: "Active",          color: "text-green-400",  border: "border-green-500/30",  bg: "bg-green-500/5",  Icon: CheckCircle },
  dormant:        { label: "Dormant→Keyed",   color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/5", Icon: Clock },
  planned:        { label: "Planned",         color: "text-blue-400",   border: "border-blue-500/30",   bg: "bg-blue-500/5",   Icon: ChevronRight },
  "not-applicable": { label: "Not CRTA",     color: "text-white/40",   border: "border-white/15",       bg: "bg-white/2",      Icon: AlertTriangle },
};

function AlgRow({ a }: { a: AlgEntry }) {
  const cfg = STATUS_CONFIG[a.status];
  const Icon = cfg.Icon;
  return (
    <div className={`rounded-lg border ${cfg.border} ${cfg.bg} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-xs font-black font-mono ${cfg.color}`}>{a.id}</span>
            <span className={`text-[9px] font-mono border ${cfg.border} px-2 py-0.5 rounded ${cfg.color} flex items-center gap-1`}>
              <Icon className="w-2.5 h-2.5" />
              {cfg.label}
            </span>
          </div>
          <p className="text-[10px] font-mono text-white/45">{a.fipsRef} · {a.cnsaRef}</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] font-mono text-white/35">{a.algorithm}</p>
        </div>
      </div>

      <p className="text-xs font-bold text-white/85 mb-1">{a.purpose}</p>
      <p className="text-[10px] text-muted-foreground leading-relaxed mb-3">{a.primitiveDetail}</p>

      <div className="grid sm:grid-cols-2 gap-2">
        <div className="rounded border border-white/8 bg-black/20 p-2">
          <p className="text-[9px] uppercase tracking-widest text-white/40 font-mono mb-1">Activated by</p>
          <p className="text-[10px] text-white/65">{a.activatedBy}</p>
        </div>
        <div className="rounded border border-white/8 bg-black/20 p-2">
          <p className="text-[9px] uppercase tracking-widest text-white/40 font-mono mb-1">CRTA chains</p>
          <p className="text-[10px] text-white/65">{a.crtaChains.join(" · ")}</p>
        </div>
      </div>

      <div className={`mt-3 rounded border ${cfg.border} p-2`}>
        <p className="text-[9px] uppercase tracking-widest text-white/40 font-mono mb-0.5">Honest scope</p>
        <p className="text-[10px] text-white/60 leading-relaxed">{a.honestNote}</p>
      </div>
    </div>
  );
}

const POSTURE_ITEMS = [
  { label: "NIST FIPS 203 (ML-KEM)", status: "active-in-rpker", note: "Wired in PCM-LXVIII RPKER; dormant-until-RTOS-configured" },
  { label: "NIST FIPS 204 (ML-DSA)", status: "active-in-pqcb-qsr", note: "Live in PQCB (PCM-LXV) + QSR (PCM-CVI); dormant-until-key" },
  { label: "NIST FIPS 205 (SLH-DSA)", status: "planned", note: "Roadmap — not yet implemented" },
  { label: "CNSA 2.0 Hash (SHA-384+)", status: "dormant", note: "HACR (PCM-XL) provides hash-agility; SHA-384 active when AUDIT_HMAC_ALG=sha384" },
  { label: "CNSA 2.0 Symmetric (AES-256)", status: "partial", note: "Enclave telemetry; field-level encryption roadmap" },
  { label: "HNDL Threat Coverage", status: "partial", note: "ML-DSA receipts resist harvest-now-decrypt-later; HMAC-only chains do not" },
];

export default function PqcManifest() {
  const activeCount  = ALGORITHMS.filter(a => a.status === "active").length;
  const dormantCount = ALGORITHMS.filter(a => a.status === "dormant").length;
  const plannedCount = ALGORITHMS.filter(a => a.status === "planned").length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-12">

        {/* Provenance pills */}
        <div className="flex flex-wrap gap-2 mb-8">
          {["GP-PQM-001", "NIST FIPS 203/204/205", "CNSA 2.0 Algorithm Map", "PCM-CVIII · GP-#128"].map(p => (
            <span key={p} className="text-[9px] font-mono border border-border/30 px-2 py-1 rounded text-white/55">{p}</span>
          ))}
        </div>

        {/* Hero */}
        <div className="mb-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/80 font-mono mb-2">Guardian Posse™ VeriGate</p>
          <h1 className="text-4xl font-black text-white leading-tight mb-4">
            PQC Compliance<br/>
            <span className="text-primary">Algorithm Manifest</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            A live map of every post-quantum algorithm in the Guardian Posse / VeriGate chain stack —
            what is active, what is dormant-until-keyed, and what is planned.
            Honest posture: no CMVP certificate, no FIPS 140-3 validation.
            Designed for DoD, financial, and healthcare buyers evaluating CNSA 2.0 transition timelines.
          </p>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-3 mb-10">
          {[
            { label: "Active primitives",  value: activeCount,  color: "text-green-400" },
            { label: "Dormant→Keyed",      value: dormantCount, color: "text-yellow-400" },
            { label: "Planned",            value: plannedCount, color: "text-blue-400" },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-border/25 bg-white/2 p-4 text-center">
              <p className={`text-2xl font-black font-mono ${s.color}`}>{s.value}</p>
              <p className="text-[9px] text-white/50 uppercase tracking-wider mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* CNSA 2.0 posture summary */}
        <section className="mb-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">CNSA 2.0 Transition Posture</p>
          <h2 className="text-2xl font-black text-white mb-5">NSA Algorithm Suite Checklist</h2>
          <div className="rounded-lg border border-border/25 bg-white/2 divide-y divide-border/20">
            {POSTURE_ITEMS.map(item => {
              const isGood = item.status.includes("active");
              const isPartial = item.status === "partial" || item.status === "dormant";
              const Icon = isGood ? CheckCircle : isPartial ? Clock : ChevronRight;
              const color = isGood ? "text-green-400" : isPartial ? "text-yellow-400" : "text-blue-400";
              return (
                <div key={item.label} className="flex items-start gap-3 p-4">
                  <Icon className={`w-4 h-4 ${color} shrink-0 mt-0.5`} />
                  <div>
                    <p className={`text-xs font-bold ${color}`}>{item.label}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{item.note}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 rounded border border-yellow-500/20 bg-yellow-500/5 p-3">
            <p className="text-[10px] text-yellow-300/80 leading-relaxed">
              <strong className="text-yellow-300">Self-assessment posture.</strong>{" "}
              This manifest is an operator self-declaration. It is not a CMVP validation, FIPS 140-3 certificate,
              or DoD-approved cryptographic module assessment. Algorithms are implemented in software only.
            </p>
          </div>
        </section>

        {/* Algorithm entries */}
        <section className="mb-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Algorithm Stack Detail</p>
          <h2 className="text-2xl font-black text-white mb-5">Per-Primitive Specification</h2>
          <div className="space-y-4">
            {ALGORITHMS.map(a => <AlgRow key={a.id} a={a} />)}
          </div>
        </section>

        {/* HNDL threat model */}
        <section className="mb-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Threat Model</p>
          <h2 className="text-2xl font-black text-white mb-5">Harvest-Now-Decrypt-Later Coverage</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-5">
              <ShieldCheck className="w-5 h-5 text-red-400 mb-2" />
              <p className="text-xs font-bold text-red-300 mb-2">HMAC-only receipts</p>
              <p className="text-[10px] text-white/60 leading-relaxed">
                Receipts sealed only with HMAC-SHA-256 are vulnerable to harvest-now-decrypt-later:
                a quantum adversary who stores the ciphertext today could forge chain integrity once
                cryptographically-relevant quantum computers (CRQC) become available (~2030–2035 estimate).
              </p>
            </div>
            <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-5">
              <ShieldCheck className="w-5 h-5 text-green-400 mb-2" />
              <p className="text-xs font-bold text-green-300 mb-2">ML-DSA-65 QSR receipts</p>
              <p className="text-[10px] text-white/60 leading-relaxed">
                Receipts co-signed with ML-DSA-65 (FIPS 204 / Dilithium) remain unforgeable against
                any known quantum algorithm. The lattice problem underlying Dilithium has no sub-exponential
                quantum algorithm. QSR signing activates with QSR_SECRET_KEY + QSR_PUBLIC_KEY.
              </p>
            </div>
          </div>
          <div className="mt-4 rounded-lg border border-border/20 bg-white/2 p-4">
            <p className="text-[10px] text-white/55 leading-relaxed">
              <strong className="text-white/80">Migration path:</strong>{" "}
              Step 1 — Activate HMAC-SHA-384 via HACR (AUDIT_HMAC_ALG=sha384).
              Step 2 — Generate ML-DSA-65 keypairs for PQCB and QSR, activate receipt signing.
              Step 3 — Evaluate SLH-DSA for long-lived archive sealing (FIPS 205).
              Step 4 — Integrate CMVP-validated modules when commercially available.
              Each step is independently activatable without breaking existing receipt chains.
            </p>
          </div>
        </section>

        {/* Related links */}
        <section className="border-t border-border/20 pt-8">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Related</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { label: "Quantum Readiness Ladder", sub: "L0–L4 posture per compliance item", href: "/quantum-readiness" },
              { label: "VCG Trade Governance", sub: "PCM TGR chain — first QSR integration target", href: "/vcg-integration" },
              { label: "AI Inference CRTA Bridge", sub: "Per-inference ICR receipt + QSR signing", href: "/inference-crta" },
            ].map(l => (
              <a
                key={l.href}
                href={l.href}
                className="flex items-start gap-3 rounded-lg border border-border/25 bg-white/2 p-4 hover:brightness-110 transition-all group"
              >
                <div className="flex-1">
                  <p className="text-xs font-bold text-white/90 mb-0.5">{l.label}</p>
                  <p className="text-[9px] text-muted-foreground/80 leading-relaxed">{l.sub}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-white/30 shrink-0 mt-0.5 group-hover:text-white/60 transition-colors" />
              </a>
            ))}
          </div>
        </section>

      </main>
    </div>
  );
}
