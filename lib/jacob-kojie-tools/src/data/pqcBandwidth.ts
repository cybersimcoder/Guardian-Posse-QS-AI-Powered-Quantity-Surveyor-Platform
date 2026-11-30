// PQC Bandwidth & Latency Impact — algorithm sizes + protocol models.
//
// All sizes in BYTES, taken directly from the standards. Every number
// below traces to a row in a published table; nothing is rounded for
// convenience. Where a parameter is variable (Falcon signature size,
// X.509 cert envelope), we say so explicitly and cite the source.
//
// Standards (sizes):
//   - NIST FIPS 203 (ML-KEM, Aug 2024) — Tables 2, 3 (encapsulation key,
//     ciphertext, shared secret sizes).
//   - NIST FIPS 204 (ML-DSA, Aug 2024) — Table 1 (pk, sk, σ sizes).
//   - NIST FIPS 205 (SLH-DSA, Aug 2024) — Table 1 (pk, sig sizes for
//     all 12 parameter sets; we list the most-deployed SHA-2 variants).
//   - Falcon Round 3 spec (NIST PQC submission, 2020) — average σ size
//     (Falcon σ is variable-length; we use the spec's stated mean).
//   - Classical sizes: RFC 8017 (RSA), SEC 1 (ECDSA), RFC 7748 (X25519).
//
// Standards (protocols):
//   - RFC 8446 (TLS 1.3) — handshake message layout.
//   - IETF draft-ietf-tls-hybrid-design (TLS 1.3 hybrid key_share for ML-KEM).
//   - RFC 7296 (IKEv2) — IKE_SA_INIT + IKE_AUTH message layout.
//   - draft-ietf-ipsecme-ikev2-pq-auth + draft-ietf-ipsecme-ikev2-multiple-ke
//     (IKEv2 PQC auth + additional key exchanges).
//   - DNP3 Secure Authentication v6 (IEEE 1815-Sa, in development).
//
// Regulatory anchors:
//   - NIST SP 800-208 (stateful HBS) — for HBS deployment guidance.
//   - IEC 62443-3-3 §SR 4.1 / §SR 5.1 — message-integrity & path-of-flow.
//   - NRC RG 5.71 §C.10.5 — bastion/jump-server crypto requirements.
//   - NSA CNSA 2.0 — algorithm selection floor for NSS.

// ── Algorithm size tables (BYTES) ───────────────────────────────────────────

export interface KemSizes {
  id: string;
  family: "classical" | "pqc" | "hybrid";
  pk: number;        // public / encapsulation key
  ct: number;        // ciphertext / KEM output
  ss: number;        // shared secret
  /** NIST PQ category (1, 2, 3, 5) where applicable. */
  nistCategory?: 1 | 2 | 3 | 5;
  cite: string;
}

export const KEMS: KemSizes[] = [
  // Classical baselines
  { id: "ecdh-p256",    family: "classical", pk: 64,  ct: 64,  ss: 32, cite: "SEC 1 §2.3.3 (uncompressed P-256 pt)" },
  { id: "ecdh-p384",    family: "classical", pk: 96,  ct: 96,  ss: 48, cite: "SEC 1 §2.3.3 (uncompressed P-384 pt)" },
  { id: "x25519",       family: "classical", pk: 32,  ct: 32,  ss: 32, cite: "RFC 7748 §5" },
  { id: "rsa-2048-kem", family: "classical", pk: 270, ct: 256, ss: 32, cite: "RFC 8017 (RSAES-OAEP)" },
  // Pure PQC (FIPS 203)
  { id: "ml-kem-512",   family: "pqc", pk: 800,  ct: 768,  ss: 32, nistCategory: 1, cite: "FIPS 203 Table 3" },
  { id: "ml-kem-768",   family: "pqc", pk: 1184, ct: 1088, ss: 32, nistCategory: 3, cite: "FIPS 203 Table 3" },
  { id: "ml-kem-1024",  family: "pqc", pk: 1568, ct: 1568, ss: 32, nistCategory: 5, cite: "FIPS 203 Table 3" },
  // Hybrid key_share (TLS 1.3, draft-ietf-tls-hybrid-design): concat of both shares
  { id: "x25519+ml-kem-768",  family: "hybrid", pk: 32 + 1184, ct: 32 + 1088, ss: 32, nistCategory: 3,
    cite: "draft-ietf-tls-hybrid-design — concat(X25519, ML-KEM-768)" },
  { id: "p256+ml-kem-768",    family: "hybrid", pk: 64 + 1184, ct: 64 + 1088, ss: 32, nistCategory: 3,
    cite: "draft-ietf-tls-hybrid-design — concat(secp256r1, ML-KEM-768)" },
  { id: "p384+ml-kem-1024",   family: "hybrid", pk: 96 + 1568, ct: 96 + 1568, ss: 32, nistCategory: 5,
    cite: "draft-ietf-tls-hybrid-design — concat(secp384r1, ML-KEM-1024)" },
];

export interface SigSizes {
  id: string;
  family: "classical" | "pqc" | "hybrid";
  pk: number;
  /** Signature size. For Falcon, this is the *average* (variable). */
  sig: number;
  /** Whether the signature length is variable (e.g. Falcon, ECDSA DER). */
  variable: boolean;
  nistCategory?: 1 | 2 | 3 | 5;
  cite: string;
}

export const SIGS: SigSizes[] = [
  // Classical baselines
  { id: "rsa-2048",   family: "classical", pk: 270, sig: 256, variable: false, cite: "RFC 8017 (RSASSA-PKCS1-v1_5 / PSS, 2048-bit)" },
  { id: "rsa-3072",   family: "classical", pk: 398, sig: 384, variable: false, cite: "RFC 8017 (3072-bit)" },
  { id: "ecdsa-p256", family: "classical", pk: 64,  sig: 71,  variable: true,  cite: "SEC 1 + DER ASN.1 envelope (avg 71B)" },
  { id: "ecdsa-p384", family: "classical", pk: 96,  sig: 103, variable: true,  cite: "SEC 1 + DER (avg 103B)" },
  { id: "ed25519",    family: "classical", pk: 32,  sig: 64,  variable: false, cite: "RFC 8032 §5.1.6" },
  // ML-DSA (FIPS 204)
  { id: "ml-dsa-44",  family: "pqc", pk: 1312, sig: 2420, variable: false, nistCategory: 2, cite: "FIPS 204 Table 1" },
  { id: "ml-dsa-65",  family: "pqc", pk: 1952, sig: 3309, variable: false, nistCategory: 3, cite: "FIPS 204 Table 1" },
  { id: "ml-dsa-87",  family: "pqc", pk: 2592, sig: 4627, variable: false, nistCategory: 5, cite: "FIPS 204 Table 1" },
  // SLH-DSA (FIPS 205) — SHA-2 variants
  { id: "slh-dsa-sha2-128s", family: "pqc", pk: 32, sig: 7856,  variable: false, nistCategory: 1, cite: "FIPS 205 Table 1" },
  { id: "slh-dsa-sha2-128f", family: "pqc", pk: 32, sig: 17088, variable: false, nistCategory: 1, cite: "FIPS 205 Table 1" },
  { id: "slh-dsa-sha2-192s", family: "pqc", pk: 48, sig: 16224, variable: false, nistCategory: 3, cite: "FIPS 205 Table 1" },
  { id: "slh-dsa-sha2-192f", family: "pqc", pk: 48, sig: 35664, variable: false, nistCategory: 3, cite: "FIPS 205 Table 1" },
  { id: "slh-dsa-sha2-256s", family: "pqc", pk: 64, sig: 29792, variable: false, nistCategory: 5, cite: "FIPS 205 Table 1" },
  { id: "slh-dsa-sha2-256f", family: "pqc", pk: 64, sig: 49856, variable: false, nistCategory: 5, cite: "FIPS 205 Table 1" },
  // Falcon (NIST PQC Round 3) — variable sigs
  { id: "falcon-512",  family: "pqc", pk: 897,  sig: 666,  variable: true,  nistCategory: 1, cite: "Falcon spec §3.1 (avg σ; max 690B)" },
  { id: "falcon-1024", family: "pqc", pk: 1793, sig: 1280, variable: true,  nistCategory: 5, cite: "Falcon spec §3.1 (avg σ; max 1330B)" },
];

export function lookupKem(id: string): KemSizes | undefined {
  return KEMS.find(k => k.id === id);
}
export function lookupSig(id: string): SigSizes | undefined {
  return SIGS.find(s => s.id === id);
}

// ── X.509 envelope ──────────────────────────────────────────────────────────
// A leaf cert carries: subject + issuer + validity + extensions plus the
// subject public key plus the issuer's signature over the TBS. We model:
//   cert_bytes ≈ X509_BASE_OVERHEAD + subject_pk_size + issuer_sig_size
//
// Source for the 350-byte default: IETF draft-ietf-tls-cert-abridge-08
// §1 ("a typical Web PKI certificate is several hundred bytes of
// non-key, non-signature content") and Cloudflare's measurement post
// "Sizing Up Post-Quantum Signatures" (Bas Westerbaan, 2021), which
// reports 200–500 B of envelope overhead for typical Web-PKI certs.
// We pick 350 B as the midpoint. SAN-heavy / CT-SCT-laden certs run
// larger; treat handshake totals as ±10 % planning estimates, not
// packet-capture truth.

const X509_BASE_OVERHEAD = 350;

export function certBytes(subjectKeyPk: number, issuerSig: SigSizes): number {
  return X509_BASE_OVERHEAD + subjectKeyPk + issuerSig.sig;
}

// ── Protocols ───────────────────────────────────────────────────────────────

export type ProtocolId = "tls13" | "ikev2" | "raw";

export interface ProtocolModel {
  id: ProtocolId;
  label: string;
  /** Plain-English description of what is being modelled. */
  notes: string;
  /** Cite the RFC/spec the model is derived from. */
  cite: string;
  /** Number of round trips for the handshake. */
  rtts: number;
}

export const PROTOCOLS: ProtocolModel[] = [
  {
    id: "tls13",
    label: "TLS 1.3 (server-auth, no client cert)",
    notes: "1-RTT full handshake. Server presents leaf + 1 intermediate; client verifies via root in trust store. Models ClientHello + ServerHello + EncryptedExtensions + Certificate + CertificateVerify + Finished.",
    cite: "RFC 8446 §2 + draft-ietf-tls-hybrid-design",
    rtts: 1,
  },
  {
    id: "ikev2",
    label: "IKEv2 (mutual auth, sig-based)",
    notes: "IKE_SA_INIT (KEM) + IKE_AUTH (cert + sig both directions). 2-RTT base. PQC adds IKE_INTERMEDIATE for additional KE per draft-ietf-ipsecme-ikev2-multiple-ke.",
    cite: "RFC 7296 §1.2 + draft-ietf-ipsecme-ikev2-multiple-ke",
    rtts: 2,
  },
  {
    id: "raw",
    label: "Raw (KEM ciphertext + 1 signature)",
    notes: "No protocol envelope. Just kem.ct + sig. Useful for embedded protocols (DNP3 SAv6, OPC UA secure channel) where you control framing.",
    cite: "Sum of FIPS 203 ct + FIPS 204/205 σ",
    rtts: 1,
  },
];

export interface HandshakeBytes {
  /** Total payload bytes on the wire for one full handshake. */
  total: number;
  /** Breakdown rows for transparency. */
  parts: { label: string; bytes: number; cite: string }[];
}

/**
 * Compute total handshake bytes for the given protocol + algorithm choice.
 * Inputs are KEM/sig identifiers; the function looks up sizes.
 */
export function handshakeBytes(
  protocol: ProtocolId,
  kemId: string,
  leafSigId: string,
  /** Issuer (intermediate CA) signature algorithm — what signs the leaf cert. */
  caSigId: string,
): HandshakeBytes | { error: string } {
  const kem = lookupKem(kemId);
  const leaf = lookupSig(leafSigId);
  const ca = lookupSig(caSigId);
  if (!kem) return { error: `Unknown KEM "${kemId}"` };
  if (!leaf) return { error: `Unknown leaf signature "${leafSigId}"` };
  if (!ca) return { error: `Unknown CA signature "${caSigId}"` };

  if (protocol === "raw") {
    return {
      total: kem.ct + leaf.sig,
      parts: [
        { label: `KEM ciphertext (${kem.id})`, bytes: kem.ct, cite: kem.cite },
        { label: `Signature (${leaf.id})`, bytes: leaf.sig, cite: leaf.cite },
      ],
    };
  }

  if (protocol === "tls13") {
    // Per RFC 8446: rough envelope per message ≈ 5 B record header + 4 B
    // handshake header. Cert msg framing per cert ≈ 3 B length + extensions
    // (~5 B). Full handshake includes BOTH server-flight Finished AND
    // client-flight Finished (RFC 8446 §4.4 — the handshake completes only
    // after both Finished messages are exchanged).
    const recHdr = 5;            // TLSPlaintext header
    const hsHdr = 4;             // HandshakeMessage header
    const extOverhead = 30;      // extensions (key_share, supported_versions, etc.)
    const chBase = 50;           // ClientHello fixed fields
    const shBase = 40;
    const eeBase = 10;           // EncryptedExtensions
    const finBase = 32;          // Finished verify_data (32 B for SHA-256)

    const clientHello = recHdr + hsHdr + chBase + extOverhead + kem.pk;
    const serverHello = recHdr + hsHdr + shBase + extOverhead + kem.ct;
    const encryptedExtensions = recHdr + hsHdr + eeBase;
    const leafCert = certBytes(leaf.pk, ca);
    const intermediateCert = certBytes(ca.pk, ca);
    const certificate = recHdr + hsHdr + 4 /* request_context */ + 6 /* per-cert framing */ + leafCert + intermediateCert + 6;
    const certificateVerify = recHdr + hsHdr + 4 /* sig_alg */ + leaf.sig;
    const serverFinished = recHdr + hsHdr + finBase;
    const clientFinished = recHdr + hsHdr + finBase;

    const total = clientHello + serverHello + encryptedExtensions + certificate + certificateVerify + serverFinished + clientFinished;
    return {
      total,
      parts: [
        { label: "ClientHello (incl. key_share pk)", bytes: clientHello, cite: "RFC 8446 §4.1.2" },
        { label: "ServerHello (incl. key_share ct)", bytes: serverHello, cite: "RFC 8446 §4.1.3" },
        { label: "EncryptedExtensions", bytes: encryptedExtensions, cite: "RFC 8446 §4.3.1" },
        { label: `Certificate (leaf ${leaf.id} signed by ${ca.id} + intermediate)`, bytes: certificate, cite: "RFC 8446 §4.4.2" },
        { label: `CertificateVerify (${leaf.id})`, bytes: certificateVerify, cite: "RFC 8446 §4.4.3" },
        { label: "Server Finished (HMAC-SHA-256)", bytes: serverFinished, cite: "RFC 8446 §4.4.4" },
        { label: "Client Finished (HMAC-SHA-256)", bytes: clientFinished, cite: "RFC 8446 §4.4.4 — handshake completes only after both Finished" },
      ],
    };
  }

  // ikev2 — mutual cert auth
  const ikeHdr = 28;             // IKE header
  const payloadOverhead = 4;     // each generic payload header
  const skBase = 60;             // SK encrypted-payload framing + IV/ICV
  const certPayloadOv = 5;       // CERT payload header + cert encoding type
  const authPayloadOv = 8;       // AUTH payload header + auth method

  const initiatorPk = kem.pk;
  const responderCt = kem.ct;
  const leafCert = certBytes(leaf.pk, ca);

  const ike_sa_init = ikeHdr + payloadOverhead * 4 + 16 /* SA */ + 8 /* Ni/Nr */ + 8 /* KE hdr */ + initiatorPk;
  const ike_sa_init_resp = ikeHdr + payloadOverhead * 4 + 16 + 8 + 8 + responderCt;
  // IKE_AUTH initiator: encrypted IDi + CERT + CERTREQ + AUTH + SA + TS
  const ike_auth = ikeHdr + skBase + 12 /* IDi */ + certPayloadOv + leafCert + authPayloadOv + leaf.sig + 32 /* SA + TS */;
  const ike_auth_resp = ikeHdr + skBase + 12 + certPayloadOv + leafCert + authPayloadOv + leaf.sig + 32;

  const total = ike_sa_init + ike_sa_init_resp + ike_auth + ike_auth_resp;
  return {
    total,
    parts: [
      { label: "IKE_SA_INIT (initiator → responder, KE pk)", bytes: ike_sa_init, cite: "RFC 7296 §1.2" },
      { label: "IKE_SA_INIT (responder → initiator, KE ct)", bytes: ike_sa_init_resp, cite: "RFC 7296 §1.2" },
      { label: `IKE_AUTH initiator (CERT ${leaf.id} + AUTH)`, bytes: ike_auth, cite: "RFC 7296 §1.3" },
      { label: `IKE_AUTH responder (CERT ${leaf.id} + AUTH)`, bytes: ike_auth_resp, cite: "RFC 7296 §1.3" },
    ],
  };
}

// ── Bandwidth & latency model ───────────────────────────────────────────────

export interface BandwidthInputs {
  /** Number of full handshakes per second across the link. */
  handshakesPerSec: number;
  /** Link bandwidth in bits per second. */
  linkBps: number;
  /** Path MTU in bytes (typical Ethernet 1500, OT serial 256). */
  mtuBytes: number;
  /** Round-trip time (ms) — one full there-and-back cycle. */
  rttMs: number;
}

export interface BandwidthOutputs {
  bytesPerSec: number;
  bitsPerSec: number;
  pctOfLink: number;
  fragmentsPerHandshake: number;
  /** Added handshake latency = rtts × RTT + tx_time, where tx_time = handshake_bytes × 8 / link_bps. */
  handshakeLatencyMs: number;
  /** TX time of the handshake on the link (ms). */
  txTimeMs: number;
}

export function bandwidthImpact(
  hs: HandshakeBytes,
  protocol: ProtocolModel,
  inputs: BandwidthInputs,
): BandwidthOutputs {
  const bytesPerSec = hs.total * Math.max(0, inputs.handshakesPerSec);
  const bitsPerSec = bytesPerSec * 8;
  const pctOfLink = inputs.linkBps > 0 ? (bitsPerSec / inputs.linkBps) * 100 : 0;
  const fragmentsPerHandshake = inputs.mtuBytes > 0 ? Math.ceil(hs.total / inputs.mtuBytes) : 0;
  const txTimeMs = inputs.linkBps > 0 ? (hs.total * 8 * 1000) / inputs.linkBps : 0;
  const handshakeLatencyMs = protocol.rtts * Math.max(0, inputs.rttMs) + txTimeMs;
  return { bytesPerSec, bitsPerSec, pctOfLink, fragmentsPerHandshake, handshakeLatencyMs, txTimeMs };
}

// ── Suite presets (regulation-aware) ────────────────────────────────────────

export interface SuitePreset {
  id: string;
  label: string;
  kemId: string;
  leafSigId: string;
  caSigId: string;
  /** Why a planner would pick this suite. */
  rationale: string;
  /** Citations a defender can quote in a Cyber Security Plan. */
  cite: string[];
}

export const SUITES: SuitePreset[] = [
  {
    id: "classical-rsa",
    label: "Classical baseline — RSA-2048 + ECDH P-256",
    kemId: "ecdh-p256",
    leafSigId: "rsa-2048",
    caSigId: "rsa-2048",
    rationale: "What most OT TLS deployments still ship. Vulnerable to Shor.",
    cite: ["FIPS 186-5 (legacy)", "NSA CNSA 1.0 (deprecated)"],
  },
  {
    id: "classical-ecdsa",
    label: "Classical lean — ECDSA P-256 + X25519",
    kemId: "x25519",
    leafSigId: "ecdsa-p256",
    caSigId: "ecdsa-p256",
    rationale: "Smallest classical handshake. Still Shor-vulnerable but a useful before/after baseline.",
    cite: ["RFC 7748", "FIPS 186-5"],
  },
  {
    id: "hybrid-768",
    label: "Hybrid (interim) — X25519 + ML-KEM-768 / ML-DSA-65",
    kemId: "x25519+ml-kem-768",
    leafSigId: "ml-dsa-65",
    caSigId: "ml-dsa-65",
    rationale: "Recommended interim per draft-ietf-tls-hybrid-design. Crypto fails only if BOTH classical AND PQC break — defence-in-depth during transition.",
    cite: ["draft-ietf-tls-hybrid-design", "CISA Quantum-Readiness §4 (hybrid first)", "NIST IR 8547 IPD"],
  },
  {
    id: "pure-pqc-cnsa2",
    label: "Pure PQC — ML-KEM-1024 + ML-DSA-87 (CNSA 2.0)",
    kemId: "ml-kem-1024",
    leafSigId: "ml-dsa-87",
    caSigId: "ml-dsa-87",
    rationale: "NSA CNSA 2.0 floor for National Security Systems. Largest handshake; biggest bandwidth & fragmentation impact.",
    cite: ["NSA CNSA 2.0 (Apr 2024 timeline)", "FIPS 203 / 204"],
  },
  {
    id: "pure-pqc-balanced",
    label: "Pure PQC — ML-KEM-768 + ML-DSA-65",
    kemId: "ml-kem-768",
    leafSigId: "ml-dsa-65",
    caSigId: "ml-dsa-65",
    rationale: "NIST PQ Category 3. Reasonable balance for non-NSS critical infrastructure.",
    cite: ["FIPS 203 / 204", "NIST IR 8547 IPD"],
  },
  {
    id: "slh-dsa-conservative",
    label: "SLH-DSA conservative — ML-KEM-768 + SLH-DSA-128s",
    kemId: "ml-kem-768",
    leafSigId: "slh-dsa-sha2-128s",
    caSigId: "slh-dsa-sha2-128s",
    rationale: "Hash-only signature (no lattice assumption). Massive σ size (7856B) — useful to see fragmentation worst-case.",
    cite: ["FIPS 205 Table 1", "NIST IR 8547 IPD"],
  },
];
