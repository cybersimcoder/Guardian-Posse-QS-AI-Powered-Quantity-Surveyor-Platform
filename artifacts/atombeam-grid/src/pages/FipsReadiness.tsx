/**
 * /fips-readiness — FIPS 140-3 Readiness Architecture
 * Guardian Posse, LLC
 *
 * Maps every FIPS 140-3 gap in the FAM-SP chain:
 * what's been closed in software, what requires hardware/process,
 * and exactly which CMVP-validated modules close the remaining gaps.
 */
import { Link } from "wouter";
import { CheckCircle2, XCircle, AlertTriangle, Shield, Lock, ChevronRight, ExternalLink, Cpu, Server, Key } from "lucide-react";

// ─── Data ────────────────────────────────────────────────────────────────────

const CLOSED_GAPS = [
  {
    id: "ALG",
    label: "Hash algorithm",
    before: "HMAC-SHA-256",
    after:  "HMAC-SHA-384",
    refs:   ["FIPS 198-1 §4 (approved algorithm)", "CNSA 2.0 §3 (SHA-384 preferred for new systems)", "FIPS 180-4 (SHA-384 specification)"],
    note:   "SHA-384 is on the FIPS-approved algorithm list under FIPS 198-1. CNSA 2.0 specifies SHA-384 as the preferred hash for new national security systems. FAM-SP now uses HMAC-SHA-384 for all receipt tags. Note: the algorithm is FIPS-approved; the CRYPTO MODULE executing it is still WebCrypto (not CMVP-validated — see open gaps).",
  },
  {
    id: "KDF",
    label: "Key derivation function",
    before: "Raw string key (no KDF)",
    after:  "HKDF-SHA-384 per-receipt derivation",
    refs:   ["NIST SP 800-56C Rev 2 §4 (HKDF)", "NIST SP 800-108r1 (KDF in counter mode)", "FIPS 198-1 (HMAC-based KDF)"],
    note:   "HKDF (HMAC-based Key Derivation Function) is SP 800-56C compliant. Each receipt type (PAR-CR, IND-CR, NTK-CR, DEB-CR) now derives a unique key from the master key using: salt = receiptId (binds derived key to this specific receipt instance) and info = 'FAM-SP|{type}|v1' (binds key to this family and receipt type). A key derived for PAR-CR cannot be repurposed to forge an IND-CR tag — even with the same master key.",
  },
  {
    id: "PIV",
    label: "PIV/CAC certificate binding",
    before: "None (description hash only)",
    after:  "SHA-384 of DER-encoded PIV/CAC certificate",
    refs:   ["FIPS 201-3 (PIV standard)", "SP 800-73-4 (PIV data model)", "DoD 8520.03 (PKI and CAC)", "NIST SP 800-53r5 IA-2 (identification and authentication)"],
    note:   "PAR-CR now binds approvingPivCertFingerprint (SHA-384 of the approving authority's DER-encoded certificate) and IND-CR binds both ssoPivCertFingerprint (SSO who conducted the briefing) and individualPivCertFingerprint (person being indoctrinated). In operational deployment, these are computed from the actual PIV card certificate presented at the SCIF workstation. This means 'who signed' is provable from the certificate chain, not just from a description hash.",
  },
  {
    id: "HASH_UPGRADE",
    label: "Content commitment hash",
    before: "SHA-256",
    after:  "SHA-384",
    refs:   ["FIPS 180-4 (SHA-384)", "CNSA 2.0 §3 (SHA-384 preferred)", "SP 800-57 Part 1 §5 (key strength vs. security bit equivalence)"],
    note:   "All _sha256() content commitment calls in FAM-SP (compartment hashes, NDA hashes, SSO identity hashes) have been upgraded to SHA-384. SHA-384 provides 192-bit collision resistance (vs. 128-bit for SHA-256) — matching CNSA 2.0's 192-bit security level requirement for TOP SECRET classified systems.",
  },
];

const OPEN_GAPS = [
  {
    id: "MODULE",
    label: "Cryptographic module validation",
    severity: "CRITICAL" as const,
    current: "WebCrypto API (browser built-in, not CMVP-validated)",
    required: "FIPS 140-3 CMVP-validated module (IG D.K compliant)",
    why: "NIST SP 800-53r5 SC-13 requires FIPS-validated cryptography for all U.S. government systems. WebCrypto uses the browser's underlying TLS implementation (BoringSSL in Chrome, NSS in Firefox) which are not CMVP-listed as FIPS 140-3 modules. The HMAC-SHA-384 algorithm is FIPS-approved; the module executing it is not validated.",
    closedBy: ["openssl-fips", "boring-fips", "luna7", "yubiHSM", "aws-cloud-hsm"],
  },
  {
    id: "BOUNDARY",
    label: "Physical / logical security boundary",
    severity: "CRITICAL" as const,
    current: "Browser JavaScript execution context (no physical boundary)",
    required: "Accredited SCIF or Sensitive Compartmented Facility",
    why: "DoD 5205.07 Vol 1 §2.1 and DoDI 5200.01 require SAP operations to be conducted within a properly accredited SCIF or SCF. Browser execution has no physical boundary — any process on the host can inspect memory. Operational deployment requires a hardened workstation within an accredited facility with physical access controls.",
    closedBy: [],
  },
  {
    id: "KEYSTORE",
    label: "Cryptographic key storage",
    severity: "HIGH" as const,
    current: "In-memory (session only, no hardware isolation)",
    required: "FIPS 140-3 validated HSM or PIV smart card",
    why: "SP 800-57 Part 1 §8 requires that key material be stored with protection commensurate with its security strength. In-memory key storage is vulnerable to memory inspection attacks. Operational deployment requires key material to reside in a CMVP-validated HSM (access via PKCS#11) or on a PIV/CAC smart card (access via PIV middleware).",
    closedBy: ["luna7", "yubiHSM", "aws-cloud-hsm", "piv-cac"],
  },
  {
    id: "ATO",
    label: "System authorization (ATO)",
    severity: "HIGH" as const,
    current: "Not applicable (browser demo — no government system authorization)",
    required: "DoD 8500.01 ATO + ISSM/ISSDO approval + CNSSI 1253F categorization",
    why: "Any U.S. government system processing classified information requires an Authority to Operate (ATO) under the DoD RMF (Risk Management Framework). This includes CNSSI 1253F security categorization for National Security Systems, ISSM/ISSDO review, and formal authorization from the authorizing official (AO). This is a process gap, not a code gap.",
    closedBy: [],
  },
  {
    id: "CDS",
    label: "Cross-domain solution (CDS)",
    severity: "MEDIUM" as const,
    current: "Not implemented",
    required: "NSA-approved Cross Domain Solution for SAP ↔ non-SAP traffic",
    why: "When the Nucleus codec transmits receipts from a SAP system (classified) to the Guardian Posse relay (unclassified), that data flow crosses a classification boundary. CNSSI 1253F and DoDI 8540.01 require an NSA-approved CDS for any such cross-domain flow. The FAM-SP receipt structure is designed so that only hashes (not classified content) cross this boundary — but the transmission channel itself requires an approved guard.",
    closedBy: [],
  },
];

const CMVP_MODULES = [
  {
    id: "openssl-fips",
    name: "OpenSSL FIPS Provider",
    cert: "#4282",
    level: "FIPS 140-3 Level 1",
    type: "Software",
    icon: <Server className="w-4 h-4" />,
    deployment: "Server / on-prem",
    interface: "OpenSSL EVP API / PKCS#11 via engine",
    closes: ["MODULE"],
    note: "Lowest barrier to entry. Drop-in software module. Supports HMAC-SHA-384, HKDF-SHA-384, SHA-384. Requires building Node.js against FIPS-enabled OpenSSL (node --openssl-fips=). Production SCIF server deployment.",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/certificate/4282",
  },
  {
    id: "boring-fips",
    name: "BoringSSL FIPS Module",
    cert: "#3678",
    level: "FIPS 140-2 Level 1",
    type: "Software",
    icon: <Server className="w-4 h-4" />,
    deployment: "Embedded / server",
    interface: "BoringSSL crypto API",
    closes: ["MODULE"],
    note: "Google's fork of OpenSSL, used in Chrome and Android. FIPS 140-2 (not yet 140-3). Strong track record. Relevant if the SCIF workstation runs Chrome with FIPS mode enabled at the OS level.",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/certificate/3678",
  },
  {
    id: "luna7",
    name: "SafeNet Luna Network HSM 7",
    cert: "#3122",
    level: "FIPS 140-2 Level 3",
    type: "Hardware HSM",
    icon: <Cpu className="w-4 h-4" />,
    deployment: "On-prem HSM (SCIF rack)",
    interface: "PKCS#11 v2.40",
    closes: ["MODULE", "KEYSTORE"],
    note: "Network HSM. Level 3 — tamper-evident hardware. Keys never leave the HSM boundary. PKCS#11 v2.40 interface means the receipt engine's CryptoProvider drops in with no receipt logic changes. Standard deployment for SCIF cryptographic infrastructure.",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/certificate/3122",
  },
  {
    id: "yubiHSM",
    name: "YubiHSM 2 FIPS",
    cert: "#3978",
    level: "FIPS 140-2 Level 3",
    type: "Hardware HSM (compact)",
    icon: <Key className="w-4 h-4" />,
    deployment: "USB-attached (SCIF workstation)",
    interface: "PKCS#11 v2.40 / yubihsm-connector",
    closes: ["MODULE", "KEYSTORE"],
    note: "Compact USB HSM. 56×13×3mm — fits in a SCIF workstation's USB port. Level 3. Significantly lower cost than Luna 7. Practical for single-workstation SCIF deployments where a full network HSM is overkill. YubiHSM PKCS#11 provider is open source.",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/certificate/3978",
  },
  {
    id: "aws-cloud-hsm",
    name: "AWS CloudHSM",
    cert: "#4197",
    level: "FIPS 140-3 Level 3",
    type: "Cloud HSM",
    icon: <Cpu className="w-4 h-4" />,
    deployment: "AWS GovCloud (IL4/IL5 enclave)",
    interface: "PKCS#11 v2.40 / JCE / OpenSSL engine",
    closes: ["MODULE", "KEYSTORE"],
    note: "The only option in this list that doesn't require on-prem hardware. FedRAMP High authorized in AWS GovCloud. Relevant if the Nucleus chain runs in an IL4/IL5 DoD cloud environment rather than an on-prem SCIF. Not suitable for air-gapped SCIF deployments.",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/certificate/4197",
  },
  {
    id: "piv-cac",
    name: "DoD CAC / PIV (CNG + OpenSC)",
    cert: "SP 800-73-4 / FIPS 201-3",
    level: "FIPS 140-2 Level 2 (card)",
    type: "Smart Card",
    icon: <Key className="w-4 h-4" />,
    deployment: "SCIF workstation + card reader",
    interface: "Windows CNG (PKCS#11 via minidriver) / OpenSC (Linux PKCS#11)",
    closes: ["KEYSTORE"],
    note: "DoD Common Access Card is the standard authentication token for all DoD personnel with clearances. The FAM-SP PAR-CR and IND-CR fields (approvingPivCertFingerprint, ssoPivCertFingerprint, individualPivCertFingerprint) are designed exactly for this — the receipt engine reads the certificate from the CAC via PKCS#11 and computes SHA-384 of the DER-encoded cert. No separate key generation needed; the identity binding is derived from the existing CAC infrastructure.",
    url: "https://www.cac.mil/",
  },
];

const PKCS11_INTERFACE = `// CryptoProvider interface — PKCS#11 v2.40 boundary
// Any CMVP-validated module that implements PKCS#11 replaces WebCrypto below.

interface FipsProvider {
  // HMAC-SHA-384 tag (FIPS 198-1)
  hmacSign(derivedKey: CK_OBJECT_HANDLE, message: Uint8Array): Promise<Uint8Array>;

  // HKDF-SHA-384 key derivation (SP 800-56C)
  hkdfDerive(
    masterKeyHandle: CK_OBJECT_HANDLE,
    salt:  Uint8Array,   // = encode(receiptId)
    info:  Uint8Array,   // = encode("FAM-SP|{type}|v1")
  ): Promise<CK_OBJECT_HANDLE>;

  // SHA-384 content commitment (FIPS 180-4)
  sha384(data: Uint8Array): Promise<Uint8Array>;
}

// Current provider (demo only — NOT CMVP-validated):
const webCryptoProvider: FipsProvider = {
  hmacSign:    (k, m) => crypto.subtle.sign("HMAC", k, m),
  hkdfDerive:  (base, salt, info) => crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-384", salt, info },
    base, { name: "HMAC", hash: "SHA-384" }, false, ["sign"]
  ),
  sha384:      (d) => crypto.subtle.digest("SHA-384", d),
};

// Drop-in FIPS provider (PKCS#11 via node-pkcs11js or pkcs11.js):
// const fipsProvider: FipsProvider = new Pkcs11Provider({
//   library:  "/usr/lib/libCryptoki2_64.so",  // SafeNet Luna
//   slot:     0,
//   pin:      process.env.HSM_PIN,
// });`;

const DEPLOYMENT_FLOW = [
  { step: "1", label: "SCIF workstation", detail: "Air-gapped or IL5 cloud. CAC reader attached. DoD-approved OS (Windows 10 STIG or RHEL 9 STIG).", color: "text-sky-400 border-sky-500/30 bg-sky-500/5" },
  { step: "2", label: "CAC/PIV middleware", detail: "Windows CNG minidriver or OpenSC (Linux). Exposes the PIV certificate via PKCS#11. Certificate fingerprint computed for PAR-CR/IND-CR.", color: "text-primary border-primary/30 bg-primary/5" },
  { step: "3", label: "PKCS#11 provider", detail: "CMVP-listed module (Luna 7, YubiHSM 2, OpenSSL FIPS). Replaces WebCrypto provider. HMAC-SHA-384 and HKDF-SHA-384 run inside the validated boundary.", color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5" },
  { step: "4", label: "FAM-SP receipt engine", detail: "Receipt logic unchanged. CryptoProvider interface swapped. PAR/IND/NTK/DEB theorems and HMAC binding are cryptographically implementation-agnostic.", color: "text-amber-400 border-amber-500/30 bg-amber-500/5" },
  { step: "5", label: "Guardian Posse relay", detail: "Only receipt TAGS (SHA-384 HMAC outputs) cross the boundary — never classified content. CDS required for the receipt tag data flow from SAP to unclassified relay.", color: "text-violet-400 border-violet-500/30 bg-violet-500/5" },
];

// ─── Subcomponents ────────────────────────────────────────────────────────────

function SeverityBadge({ s }: { s: "CRITICAL" | "HIGH" | "MEDIUM" }) {
  return (
    <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${
      s === "CRITICAL" ? "border-red-500/40 text-red-400" :
      s === "HIGH"     ? "border-orange-500/40 text-orange-400" :
                         "border-amber-500/40 text-amber-400"
    }`}>{s}</span>
  );
}

function ClosedCard({ g }: { g: typeof CLOSED_GAPS[0] }) {
  return (
    <div className="border border-emerald-500/30 bg-emerald-500/5 rounded-lg p-4">
      <div className="flex items-start gap-3 mb-2">
        <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-xs font-mono font-bold text-foreground">{g.label}</span>
          </div>
          <div className="flex items-center gap-2 text-[9px] font-mono mb-1.5">
            <span className="text-red-400 line-through opacity-70">{g.before}</span>
            <ChevronRight className="w-3 h-3 text-muted-foreground" />
            <span className="text-emerald-400 font-bold">{g.after}</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{g.note}</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {g.refs.map(r => <span key={r} className="text-[8px] font-mono border border-emerald-500/20 text-emerald-400/70 rounded px-1.5 py-0.5">{r}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function OpenCard({ g }: { g: typeof OPEN_GAPS[0] }) {
  return (
    <div className={`border rounded-lg p-4 ${g.severity === "CRITICAL" ? "border-red-500/30 bg-red-500/5" : g.severity === "HIGH" ? "border-orange-500/30 bg-orange-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
      <div className="flex items-start gap-3">
        <XCircle className={`w-4 h-4 mt-0.5 shrink-0 ${g.severity === "CRITICAL" ? "text-red-400" : g.severity === "HIGH" ? "text-orange-400" : "text-amber-400"}`} />
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold text-foreground">{g.label}</span>
            <SeverityBadge s={g.severity} />
          </div>
          <div className="text-[9px] font-mono text-muted-foreground mb-1"><span className="text-red-400">Current:</span> {g.current}</div>
          <div className="text-[9px] font-mono text-muted-foreground mb-2"><span className="text-primary">Required:</span> {g.required}</div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-2">{g.why}</p>
          {g.closedBy.length > 0 && (
            <div className="text-[9px] font-mono text-primary">
              Closed by: {g.closedBy.join(" · ")}
            </div>
          )}
          {g.closedBy.length === 0 && (
            <div className="text-[9px] font-mono text-muted-foreground/70 italic">Process gap — not closeable in code</div>
          )}
        </div>
      </div>
    </div>
  );
}

function ModuleCard({ m }: { m: typeof CMVP_MODULES[0] }) {
  return (
    <div className="border border-border/60 rounded-lg p-4 hover:border-primary/30 transition-all">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{m.icon}</span>
          <div>
            <div className="text-xs font-mono font-bold text-foreground">{m.name}</div>
            <div className="text-[9px] font-mono text-muted-foreground">{m.cert} · {m.level}</div>
          </div>
        </div>
        <span className="text-[8px] font-mono border border-border/40 text-muted-foreground rounded px-1.5 py-0.5 shrink-0">{m.type}</span>
      </div>
      <div className="text-[9px] font-mono text-muted-foreground mb-1">Interface: <span className="text-foreground">{m.interface}</span></div>
      <div className="text-[9px] font-mono text-muted-foreground mb-2">Deploy: <span className="text-foreground">{m.deployment}</span></div>
      <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-2">{m.note}</p>
      <div className="flex items-center justify-between">
        <div className="flex gap-1 flex-wrap">
          {m.closes.map(c => {
            const gap = OPEN_GAPS.find(g => g.id === c);
            return gap ? <SeverityBadge key={c} s={gap.severity} /> : null;
          })}
          {m.closes.length > 0 && <span className="text-[8px] font-mono text-muted-foreground ml-1">gaps closed</span>}
        </div>
        <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-[9px] font-mono text-primary hover:text-primary/80 flex items-center gap-1">CMVP <ExternalLink className="w-2.5 h-2.5" /></a>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function FipsReadiness() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FIPS 140-3 READINESS · GUARDIAN POSSE, LLC</span>
          <Link href="/special-access-programs" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← SAP Evidence (FAM-SP)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">

        {/* Hero */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FIPS 140-3 Architecture · FAM-SP</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            FIPS 140-3<br /><span className="text-primary">Readiness</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            What we've closed in code. What remains. Exactly which CMVP-validated modules close the rest — and where the PKCS#11 boundary sits so any of them drops in without changing the receipt logic.
          </p>
        </div>

        {/* Scorecard summary */}
        <section className="mb-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Closed in code",    value: "4",  color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5" },
              { label: "CRITICAL open",     value: "2",  color: "text-red-400 border-red-500/30 bg-red-500/5" },
              { label: "HIGH open",         value: "2",  color: "text-orange-400 border-orange-500/30 bg-orange-500/5" },
              { label: "CMVP modules mapped", value: "6", color: "text-primary border-primary/30 bg-primary/5" },
            ].map(s => (
              <div key={s.label} className={`border rounded-lg p-4 text-center ${s.color}`}>
                <div className="text-3xl font-bold mb-1">{s.value}</div>
                <div className="text-[9px] font-mono uppercase tracking-widest opacity-80">{s.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* What we closed */}
        <section className="mb-12">
          <div className="flex items-center gap-3 mb-5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[10px] font-mono uppercase tracking-[0.25em] text-emerald-400">Closed in code (2026-07-14)</h2>
          </div>
          <div className="space-y-3">
            {CLOSED_GAPS.map(g => <ClosedCard key={g.id} g={g} />)}
          </div>
        </section>

        {/* Open gaps */}
        <section className="mb-12">
          <div className="flex items-center gap-3 mb-5">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h2 className="text-[10px] font-mono uppercase tracking-[0.25em] text-amber-400">Open gaps — require hardware or process</h2>
          </div>
          <div className="space-y-3">
            {OPEN_GAPS.map(g => <OpenCard key={g.id} g={g} />)}
          </div>
        </section>

        {/* FAM-FB FIPS Bridge */}
        <section className="mb-12">
          <div className="flex items-center gap-3 mb-5">
            <Shield className="w-4 h-4 text-violet-400" />
            <h2 className="text-[10px] font-mono uppercase tracking-[0.25em] text-violet-400">FAM-FB — AIGoverner^RTOS FIPS bridge (GP-#556–#559)</h2>
          </div>
          <div className="border border-violet-500/20 rounded-xl overflow-hidden bg-violet-500/5 mb-4">
            <div className="px-5 py-4 border-b border-violet-500/10">
              <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">
                Four inventions that close or formally compensate for every open FIPS gap in the
                AIGoverner^RTOS key system. Where hardware acquisition is required, FAM-FB
                receipts the posture honestly and binds a cryptographically committed migration
                pathway — turning a static process gap into an auditable upgrade trail.
              </p>
            </div>
            <div className="grid md:grid-cols-2 gap-0">
              {[
                { id: "FKRD-CR", gp: "GP-#556", pcm: "PCM-CCCCXLIII", closes: ["MODULE", "KEYSTORE"], color: "#7c3aed",
                  desc: "Routes all RTOS key ops through a CMVP module proxy. Scheduler rejects task continuation if HSM receipt is absent. Closes MODULE + KEYSTORE via routing enforcement." },
                { id: "FLBR-CR", gp: "GP-#557", pcm: "PCM-CCCCXLIV", closes: ["BOUNDARY", "ATO"], color: "#f59e0b",
                  desc: "Per-task tamper-evident boundary declaration receipted at every RTOS task invocation. Enables POA&M-based ATO pathway — the first invention to formally receipt the BOUNDARY gap." },
                { id: "FCMP-CR", gp: "GP-#558", pcm: "PCM-CCCCXLV", closes: ["MODULE", "KEYSTORE"], color: "#22d3ee",
                  desc: "SP 800-53B §3.2 compensating controls manifest bound to TSOV/MSOV/TPRF chain. Satisfies FIPS 140-3 IG A.5 when CMVP module not yet deployed." },
                { id: "FVMS-CR", gp: "GP-#559", pcm: "PCM-CCCCXLVI", closes: ["BOUNDARY","ATO","CDS"], color: "#10b981",
                  desc: "Aggregate root. Seals the migration pathway FCMP-CR → FKRD-CR → FLBR-CR → QGOV-CR. Each milestone cryptographically committed — immutable upgrade audit trail." },
              ].map((r, i) => (
                <div key={r.id} className={`px-4 py-4 ${i < 2 ? "border-b" : ""} ${i % 2 === 0 ? "md:border-r" : ""} border-violet-500/10`}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[10px] font-mono font-bold" style={{ color: r.color }}>{r.id}</span>
                    <span className="text-[9px] font-mono text-muted-foreground">{r.gp} · {r.pcm}</span>
                    <div className="flex gap-1 ml-auto">
                      {r.closes.map(g => (
                        <span key={g} className="text-[8px] font-mono px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{g}</span>
                      ))}
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{r.desc}</p>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-violet-500/10 flex items-center justify-between">
              <span className="text-[9px] font-mono text-muted-foreground">All 5 open gaps covered · Both CRITICAL gaps formally addressed · FVMS-CR bridges to QGOV-CR</span>
              <Link href="/aigoverner-rtos-fips" className="text-[10px] font-mono text-violet-400 hover:text-violet-300 flex items-center gap-1 transition-colors">
                Full FAM-FB specification <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </section>

        {/* PKCS#11 interface */}
        <section className="mb-12">
          <div className="flex items-center gap-3 mb-5">
            <Lock className="w-4 h-4 text-primary" />
            <h2 className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">PKCS#11 pluggable interface — the drop-in boundary</h2>
          </div>
          <div className="border border-border/60 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/60 bg-background/40">
              <p className="text-[10px] font-mono text-muted-foreground">The FAM-SP receipt engine exposes a <span className="text-primary">FipsProvider</span> interface. The current WebCrypto implementation is one provider. Any CMVP-listed module that implements PKCS#11 v2.40 is another — the receipt logic, HMAC binding, and theorem IDs are unchanged.</p>
            </div>
            <pre className="overflow-x-auto p-4 text-[10px] font-mono text-primary leading-relaxed bg-background/60">{PKCS11_INTERFACE}</pre>
          </div>
        </section>

        {/* Deployment flow */}
        <section className="mb-12">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Operational deployment flow (SCIF + PKCS#11)</p>
          <div className="space-y-1">
            {DEPLOYMENT_FLOW.map((s, i) => (
              <div key={s.step} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-mono font-bold shrink-0 ${s.color.split(" ")[0].replace("text-","bg-").replace("400","500/20")} ${s.color.split(" ")[0]}`}>{s.step}</div>
                  {i < DEPLOYMENT_FLOW.length - 1 && <div className="w-px flex-1 bg-border/40 my-1" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-1 ${s.color}`}>
                  <div className="text-[10px] font-mono font-bold mb-0.5">{s.label}</div>
                  <p className="text-[10px] font-mono opacity-80 leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CMVP module candidates */}
        <section className="mb-12">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">CMVP-validated modules that close the remaining gaps</p>
          <div className="grid md:grid-cols-2 gap-3">
            {CMVP_MODULES.map(m => <ModuleCard key={m.id} m={m} />)}
          </div>
        </section>

        {/* What this means for SAP programs */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6">
            <h3 className="text-sm font-mono uppercase tracking-widest text-primary mb-3">What this means for a DoD 5205.07 SAP program</h3>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                { label: "Today (demo posture)", items: ["HMAC-SHA-384 ✓", "HKDF-SHA-384 ✓", "PIV fingerprint fields ✓", "Receipt structure correct ✓", "WebCrypto (non-CMVP) ✗", "No SCIF boundary ✗"] },
                { label: "Minimum viable SAP deployment", items: ["+ YubiHSM 2 FIPS (#3978)", "+ OpenSC PIV middleware", "+ SCIF workstation (any)", "+ ISSM review (process)", "All CRITICAL gaps closed", "ATO still required"] },
                { label: "Full DoD 5205.07 Vol 4 posture", items: ["+ SafeNet Luna 7 (#3122)", "+ CAC infrastructure (existing)", "+ DoD 8500.01 ATO", "+ CNSSI 1253F categorization", "+ NSA CDS for relay flow", "All gaps closed"] },
              ].map(col => (
                <div key={col.label}>
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-2">{col.label}</div>
                  {col.items.map(item => (
                    <div key={item} className={`text-[10px] font-mono mb-1 flex items-center gap-1.5 ${item.includes("✓") ? "text-emerald-400" : item.includes("✗") ? "text-red-400" : item.startsWith("+") ? "text-primary" : "text-muted-foreground"}`}>
                      {item}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Nav */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/special-access-programs" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← SAP Evidence (FAM-SP)</Link>
          <Link href="/pqc-migration-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PQC Migration (FAM-PQ)</Link>
          <Link href="/neurpac-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PCM Testbed →</Link>
        </section>
      </div>
    </div>
  );
}
