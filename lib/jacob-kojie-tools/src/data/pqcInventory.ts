// PQC Inventory & Math-Mapping data catalog for SCADA/OT networks.
//
// Sources:
// - NIST FIPS 203 (ML-KEM, Aug 2024)
// - NIST FIPS 204 (ML-DSA, Aug 2024)
// - NIST FIPS 205 (SLH-DSA, Aug 2024)
// - NSA CNSA 2.0 (Sep 2022, updated Apr 2024) — Suite B successor
// - CISA / NSA / NIST "Quantum-Readiness: Migration to PQC" (Aug 2023)
// - IEC 62443-3-3 / -4-2 (cipher-suite implications for OT)
// - NRC 10 CFR 73.54 / RG 5.71 (nuclear cyber program)
// - NERC CIP-005-7 / CIP-007-6 (BES cyber asset cipher suites)
// - draft NIST IR 8547 (Transition to PQC standards, Nov 2024)
//
// HONESTY: Every quantum-attack line below cites a specific algorithm
// (Shor 1994 for IFP/DLP; Grover 1996 for symmetric/hash). Where the
// post-quantum replacement is still under standardization, the row says so.

export type CryptoFamily =
  | "asymmetric-encryption"
  | "key-exchange"
  | "digital-signature"
  | "symmetric-cipher"
  | "hash"
  | "mac";

export type QuantumThreat =
  | "broken"      // Shor → polynomial-time full break
  | "weakened"    // Grover → effective security halved
  | "secure";     // No known quantum advantage beyond Grover applied to a
                  // sufficiently large key

export interface AlgorithmRow {
  id: string;
  name: string;
  family: CryptoFamily;
  /** Hardness assumption / mathematical primitive. */
  math: string;
  /** Classical security in bits at the listed parameter set. */
  classicalBits: number;
  /** Post-quantum security in bits (after best-known quantum algorithm). */
  pqBits: number;
  quantum: QuantumThreat;
  /** Quantum attack of record. */
  attack: string;
  /** NIST PQC replacement, or "n/a" if symmetric primitive only needs a
   *  key-size bump. */
  pqReplacement: string;
  /** Standards reference for the replacement / migration path. */
  reference: string;
  /** NSA CNSA 2.0 timeline milestone for this primitive. */
  cnsa2Deadline: string;
  /** Where it commonly shows up in SCADA/OT network stacks. */
  otUsage: string[];
}

export const ALGORITHMS: AlgorithmRow[] = [
  {
    id: "rsa-2048",
    name: "RSA-2048",
    family: "asymmetric-encryption",
    math: "Integer Factorization Problem (IFP) — given N = p·q, recover p, q.",
    classicalBits: 112,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm (1994) factors N in O((log N)^3) on a CRQC.",
    pqReplacement: "ML-KEM-768 (Kyber) for key transport; ML-DSA-65 for signing.",
    reference: "NIST FIPS 203 (ML-KEM); FIPS 204 (ML-DSA).",
    cnsa2Deadline: "NSS: equipment must support PQC after 2027; exclusive use by 2033. Non-NSS OT — reference only.",
    otUsage: [
      "TLS 1.2/1.3 cert chains on HMI ↔ historian",
      "OPC UA Basic256Sha256 / Aes256Sha256RsaPss",
      "Vendor firmware signing (legacy)",
      "Engineering workstation VPN certs",
    ],
  },
  {
    id: "rsa-3072",
    name: "RSA-3072",
    family: "asymmetric-encryption",
    math: "Integer Factorization Problem (IFP).",
    classicalBits: 128,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm — additional bits do not change polynomial scaling.",
    pqReplacement: "ML-KEM-768 (Kyber); ML-DSA-65.",
    reference: "NIST FIPS 203 / 204; NSA CNSA 2.0.",
    cnsa2Deadline: "NSS: support after 2027, exclusive 2033. Non-NSS OT — reference only.",
    otUsage: ["High-assurance jump-server certs", "PKI roots for OT enclaves"],
  },
  {
    id: "ecdsa-p256",
    name: "ECDSA P-256",
    family: "digital-signature",
    math: "Elliptic Curve Discrete Log Problem (ECDLP) over secp256r1.",
    classicalBits: 128,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm on ECDLP — full key recovery from public key.",
    pqReplacement: "ML-DSA-65 (Dilithium) or SLH-DSA-128s (SPHINCS+).",
    reference: "NIST FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA).",
    cnsa2Deadline: "NSS: PQC support after 2027, exclusive 2033. Non-NSS OT — reference only.",
    otUsage: [
      "OPC UA Aes128Sha256RsaOaep alternative profiles",
      "DNP3 Secure Authentication v6 (draft) signing",
      "Vendor firmware signing (modern)",
      "TLS 1.3 server certs",
    ],
  },
  {
    id: "ecdsa-p384",
    name: "ECDSA P-384",
    family: "digital-signature",
    math: "Elliptic Curve Discrete Log Problem (ECDLP) over secp384r1.",
    classicalBits: 192,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm on ECDLP.",
    pqReplacement: "ML-DSA-87 or SLH-DSA-192s.",
    reference: "NIST FIPS 204 / 205; NSA CNSA 2.0 (mandates ML-DSA-87).",
    cnsa2Deadline: "NSS software/firmware signing: LMS/XMSS or SLH-DSA from 2025. Non-NSS — reference.",
    otUsage: [
      "CNSA-grade nuclear-facility VPN concentrators",
      "Safety-system firmware signing",
    ],
  },
  {
    id: "ecdh-p256",
    name: "ECDH P-256",
    family: "key-exchange",
    math: "Elliptic Curve Diffie-Hellman over secp256r1 (ECDLP).",
    classicalBits: 128,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm — recovers shared secret from captured handshake.",
    pqReplacement: "ML-KEM-768; CNSA 2.0 mandates ML-KEM-1024 for high assurance.",
    reference: "NIST FIPS 203; NSA CNSA 2.0.",
    cnsa2Deadline: "NSS: support after 2027, exclusive 2033. Non-NSS OT — reference only.",
    otUsage: [
      "TLS 1.3 (X25519, P-256, P-384 groups)",
      "IPsec/IKEv2 DH groups 19/20/21",
      "WireGuard (Curve25519)",
      "OPC UA EccBrainpoolP256r1Sha256 / EccNistP256",
    ],
  },
  {
    id: "dh-2048",
    name: "DH-2048 (MODP)",
    family: "key-exchange",
    math: "Discrete Log Problem in ℤ*_p (DLP).",
    classicalBits: 112,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm in finite-field DLP.",
    pqReplacement: "ML-KEM-768 (drop classical FFDH).",
    reference: "NIST FIPS 203.",
    cnsa2Deadline: "Already deprecated in CNSA 2.0; retire ASAP.",
    otUsage: [
      "Legacy IKEv1 / IKEv2 DH groups 14/15/16",
      "Older SSH key-exchange (diffie-hellman-group14-sha256)",
    ],
  },
  {
    id: "ed25519",
    name: "Ed25519",
    family: "digital-signature",
    math: "EdDSA over twisted Edwards curve Curve25519 (ECDLP).",
    classicalBits: 128,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm on ECDLP.",
    pqReplacement: "ML-DSA-65 or SLH-DSA-128s.",
    reference: "NIST FIPS 204 / 205.",
    cnsa2Deadline: "Same migration window as ECDSA.",
    otUsage: ["WireGuard peer keys", "Modern SSH host keys", "Firmware signing"],
  },
  {
    id: "x25519",
    name: "X25519",
    family: "key-exchange",
    math: "Curve25519 ECDH (ECDLP).",
    classicalBits: 128,
    pqBits: 0,
    quantum: "broken",
    attack: "Shor's algorithm on ECDLP.",
    pqReplacement: "ML-KEM-768. Hybrid X25519+ML-KEM-768 is the recommended interim.",
    reference: "IETF draft-ietf-tls-hybrid-design; NIST SP 800-227 (draft).",
    cnsa2Deadline: "Hybrid permitted until 2030; pure PQC after.",
    otUsage: ["TLS 1.3 default group", "WireGuard handshake"],
  },
  {
    id: "aes-128",
    name: "AES-128",
    family: "symmetric-cipher",
    math: "Substitution-permutation network on GF(2^8).",
    classicalBits: 128,
    pqBits: 64,
    quantum: "weakened",
    attack: "Grover's algorithm gives O(2^(n/2)) brute force → 64-bit effective.",
    pqReplacement: "Bump to AES-256.",
    reference: "NIST SP 800-131A Rev.2; CNSA 2.0 (AES-256 only).",
    cnsa2Deadline: "AES-128 not allowed in CNSA 2.0 — migrate to AES-256 now.",
    otUsage: [
      "TLS 1.2/1.3 AEAD (AES-128-GCM)",
      "MACsec (IEEE 802.1AE, default 128)",
      "OPC UA Aes128_Sha256_RsaOaep policy",
    ],
  },
  {
    id: "aes-192",
    name: "AES-192",
    family: "symmetric-cipher",
    math: "Substitution-permutation network on GF(2^8).",
    classicalBits: 192,
    pqBits: 96,
    quantum: "weakened",
    attack: "Grover gives 96-bit effective.",
    pqReplacement: "Bump to AES-256.",
    reference: "NIST SP 800-131A Rev.2.",
    cnsa2Deadline: "Not allowed; CNSA 2.0 standardizes on AES-256.",
    otUsage: ["Rare in OT — typically AES-128 or AES-256"],
  },
  {
    id: "aes-256",
    name: "AES-256",
    family: "symmetric-cipher",
    math: "Substitution-permutation network on GF(2^8).",
    classicalBits: 256,
    pqBits: 128,
    quantum: "secure",
    attack: "Grover gives 128-bit effective — still well above NIST Level 1.",
    pqReplacement: "n/a (already quantum-resistant when used with 256-bit keys).",
    reference: "NSA CNSA 2.0 (mandated symmetric cipher).",
    cnsa2Deadline: "Compliant. Recommended now.",
    otUsage: [
      "TLS 1.3 AES-256-GCM",
      "MACsec GCM-AES-256",
      "VPN ESP encryption",
      "Vendor data-at-rest on historians",
    ],
  },
  {
    id: "sha-1",
    name: "SHA-1",
    family: "hash",
    math: "Merkle-Damgård on 160-bit state.",
    classicalBits: 80,
    pqBits: 53,
    quantum: "broken",
    attack: "Already broken classically (SHAttered, 2017). Grover makes it worse.",
    pqReplacement: "SHA-256 minimum; SHA-384 for CNSA 2.0.",
    reference: "NIST SP 800-131A Rev.2 (SHA-1 disallowed for signing since 2014).",
    cnsa2Deadline: "Already disallowed.",
    otUsage: [
      "Legacy DNP3 Secure Auth v2/v5 HMAC-SHA1 (deprecated)",
      "Legacy IPsec, legacy SSH HMAC",
      "Some PLC firmware signatures",
    ],
  },
  {
    id: "sha-256",
    name: "SHA-256",
    family: "hash",
    math: "Merkle-Damgård on 256-bit state, 64-round compression.",
    classicalBits: 128,
    pqBits: 85,
    quantum: "secure",
    attack: "Grover gives O(2^(n/3)) for collision (BHT); preimage 2^(n/2).",
    pqReplacement: "n/a for general use; CNSA 2.0 prefers SHA-384.",
    reference: "NIST FIPS 180-4; CNSA 2.0.",
    cnsa2Deadline: "Compliant for collision resistance; CNSA 2.0 mandates SHA-384.",
    otUsage: [
      "TLS 1.3 transcript hash",
      "DNP3 Secure Auth v6 HMAC",
      "MACsec ICV",
      "Firmware integrity",
    ],
  },
  {
    id: "sha-384",
    name: "SHA-384",
    family: "hash",
    math: "SHA-512 truncated to 384 bits.",
    classicalBits: 192,
    pqBits: 128,
    quantum: "secure",
    attack: "Grover preimage 2^192.",
    pqReplacement: "n/a.",
    reference: "NSA CNSA 2.0 (mandated hash).",
    cnsa2Deadline: "Compliant. Recommended now.",
    otUsage: ["CNSA-grade nuclear/defense OT", "TLS 1.3 with P-384"],
  },
  {
    id: "sha3-256",
    name: "SHA-3-256",
    family: "hash",
    math: "Keccak-f[1600] sponge construction.",
    classicalBits: 128,
    pqBits: 85,
    quantum: "secure",
    attack: "Grover; sponge is not weakened beyond hash-family Grover bound.",
    pqReplacement: "n/a.",
    reference: "NIST FIPS 202.",
    cnsa2Deadline: "Permitted; CNSA 2.0 favors SHA-384 for migration simplicity.",
    otUsage: ["Newer firmware signing", "Some HSM integrations"],
  },
  {
    id: "md5",
    name: "MD5",
    family: "hash",
    math: "Merkle-Damgård on 128-bit state.",
    classicalBits: 18,
    pqBits: 12,
    quantum: "broken",
    attack: "Classically broken (Wang collision, 2004). Quantum makes it trivial.",
    pqReplacement: "SHA-256 minimum.",
    reference: "Disallowed by NIST since 2010; CISA forbids in OT.",
    cnsa2Deadline: "Already disallowed. Remove on detection.",
    otUsage: [
      "Legacy SNMPv3 authPriv (HMAC-MD5)",
      "Some old Windows/AD trust paths",
      "Pre-2015 OT vendor firmware",
    ],
  },
  {
    id: "3des",
    name: "3DES (TDEA)",
    family: "symmetric-cipher",
    math: "DES Feistel network applied three times (EDE).",
    classicalBits: 112,
    pqBits: 56,
    quantum: "broken",
    attack: "Sweet32 (CVE-2016-2183) classically; Grover makes 56-bit trivial.",
    pqReplacement: "AES-256.",
    reference: "NIST SP 800-67 Rev.2 (3DES disallowed after 2023).",
    cnsa2Deadline: "Already disallowed.",
    otUsage: [
      "Legacy SSH ciphers",
      "Pre-2010 SCADA radios (proprietary)",
      "Some MPLS IPsec legacy gear",
    ],
  },
  {
    id: "hmac-sha256",
    name: "HMAC-SHA-256",
    family: "mac",
    math: "Keyed Merkle-Damgård (HMAC construction over SHA-256).",
    classicalBits: 128,
    pqBits: 128,
    quantum: "secure",
    attack: "HMAC security reduces to PRF, not hash collision; Grover does not give the same √-speedup as against the underlying hash.",
    pqReplacement: "n/a.",
    reference: "NIST FIPS 198-1.",
    cnsa2Deadline: "Compliant.",
    otUsage: ["DNP3 Secure Auth v6", "MACsec ICV", "TLS 1.3 PRF"],
  },
];

// ── OT asset templates ──────────────────────────────────────────────────────
// Typical crypto inventory by OT asset type. Used to seed the inventory page
// when a user picks "Add typical asset."

export type OTAssetType =
  | "hmi"
  | "historian"
  | "rtu"
  | "plc"
  | "ews"
  | "jump-server"
  | "gateway"
  | "field-device"
  | "safety-system"
  | "ot-firewall"
  | "engineering-workstation"
  | "vendor-rmt";

export interface OTAssetTemplate {
  type: OTAssetType;
  label: string;
  desc: string;
  /** Algorithm IDs typically present. Order: most common first. */
  typicalAlgorithms: string[];
  /** Default data lifetime in years (used for HNDL scoring). */
  defaultDataLifetimeYears: number;
  /** Default confidentiality tier. */
  defaultConfidentiality: "low" | "moderate" | "high" | "critical";
}

export const OT_ASSETS: OTAssetTemplate[] = [
  {
    type: "hmi",
    label: "HMI (Human-Machine Interface)",
    desc: "Operator workstation; talks to historian, PLC over OPC UA / MQTT / DNP3.",
    typicalAlgorithms: ["rsa-2048", "ecdh-p256", "aes-128", "sha-256"],
    defaultDataLifetimeYears: 5,
    defaultConfidentiality: "moderate",
  },
  {
    type: "historian",
    label: "Process Historian",
    desc: "Long-term process data store (PI, Aspen, Canary). High HNDL exposure.",
    typicalAlgorithms: ["rsa-2048", "ecdh-p256", "aes-256", "sha-256", "hmac-sha256"],
    defaultDataLifetimeYears: 20,
    defaultConfidentiality: "high",
  },
  {
    type: "rtu",
    label: "RTU (Remote Terminal Unit)",
    desc: "Field telemetry over DNP3 / IEC 60870-5-104 / Modbus TCP.",
    typicalAlgorithms: ["aes-128", "sha-1", "hmac-sha256"],
    defaultDataLifetimeYears: 2,
    defaultConfidentiality: "moderate",
  },
  {
    type: "plc",
    label: "PLC (Programmable Logic Controller)",
    desc: "Control logic; vendor-signed firmware; engineering connection from EWS.",
    typicalAlgorithms: ["rsa-2048", "ecdsa-p256", "aes-128", "sha-256"],
    defaultDataLifetimeYears: 10,
    defaultConfidentiality: "high",
  },
  {
    type: "safety-system",
    label: "Safety Instrumented System (SIS)",
    desc: "SIL-rated safety logic solver. CNSA-grade where required (nuclear).",
    typicalAlgorithms: ["rsa-3072", "ecdsa-p384", "aes-256", "sha-384"],
    defaultDataLifetimeYears: 30,
    defaultConfidentiality: "critical",
  },
  {
    type: "ews",
    label: "Engineering Workstation",
    desc: "Programs PLC/SIS; holds source IP; high HNDL on stolen project files.",
    typicalAlgorithms: ["rsa-2048", "ecdsa-p256", "aes-256", "sha-256"],
    defaultDataLifetimeYears: 15,
    defaultConfidentiality: "critical",
  },
  {
    type: "jump-server",
    label: "OT Jump Server / Bastion",
    desc: "Sole ingress to OT enclave (RG 5.71 §C.10.5 / IEC 62443-3-3 NDR.5.1).",
    typicalAlgorithms: ["rsa-2048", "ed25519", "x25519", "aes-256", "sha-256"],
    defaultDataLifetimeYears: 7,
    defaultConfidentiality: "high",
  },
  {
    type: "gateway",
    label: "Protocol Gateway / Data Diode",
    desc: "OT↔IT bridge. TLS / IPsec on the IT side; legacy serial on OT side.",
    typicalAlgorithms: ["rsa-2048", "ecdh-p256", "aes-128", "sha-256"],
    defaultDataLifetimeYears: 5,
    defaultConfidentiality: "moderate",
  },
  {
    type: "field-device",
    label: "Field Device (Smart Sensor / Actuator)",
    desc: "HART-IP / WirelessHART / Foundation Fieldbus; often weak or no crypto.",
    typicalAlgorithms: ["aes-128", "sha-1"],
    defaultDataLifetimeYears: 1,
    defaultConfidentiality: "low",
  },
  {
    type: "ot-firewall",
    label: "OT Firewall (NGFW)",
    desc: "Zone boundary enforcement (IEC 62443-3-3 NDR.5.1).",
    typicalAlgorithms: ["rsa-2048", "ecdh-p256", "aes-256", "sha-256"],
    defaultDataLifetimeYears: 5,
    defaultConfidentiality: "high",
  },
  {
    type: "engineering-workstation",
    label: "Vendor Engineering Workstation",
    desc: "Vendor-supplied programming station; often runs old Windows + crypto.",
    typicalAlgorithms: ["rsa-2048", "sha-1", "3des", "aes-128"],
    defaultDataLifetimeYears: 10,
    defaultConfidentiality: "high",
  },
  {
    type: "vendor-rmt",
    label: "Vendor Remote-Maintenance Tunnel",
    desc: "Vendor-initiated VPN/SSH for remote support — high HNDL surface.",
    typicalAlgorithms: ["rsa-2048", "dh-2048", "aes-128", "hmac-sha256"],
    defaultDataLifetimeYears: 7,
    defaultConfidentiality: "high",
  },
];

// ── HNDL (Harvest-Now-Decrypt-Later) scoring ────────────────────────────────
// Honest model: data lifetime (years) × confidentiality weight × algorithm
// vulnerability weight. NOT a CVSS replacement — a triage signal for which
// assets to migrate first.

export const CONFIDENTIALITY_WEIGHT: Record<OTAssetTemplate["defaultConfidentiality"], number> = {
  low: 1,
  moderate: 2,
  high: 4,
  critical: 8,
};

export function vulnerabilityWeight(threat: QuantumThreat): number {
  if (threat === "broken") return 4;
  if (threat === "weakened") return 2;
  return 0;
}

/**
 * HNDL risk score for a single (asset, algorithm) pair.
 * score = lifetimeYears × confidentialityWeight × vulnerabilityWeight
 *
 * Bands:
 *   0          → no quantum exposure
 *   1–10       → low — schedule for normal refresh
 *   11–50      → moderate — plan migration in next 24 months
 *   51–200     → high — migrate in next 12 months
 *   >200       → critical — migrate now / CNSA 2.0 violation if applicable
 */
export function hndlScore(
  lifetimeYears: number,
  confidentiality: OTAssetTemplate["defaultConfidentiality"],
  threat: QuantumThreat,
): number {
  return Math.round(
    Math.max(0, lifetimeYears) *
      CONFIDENTIALITY_WEIGHT[confidentiality] *
      vulnerabilityWeight(threat),
  );
}

export function hndlBand(score: number): {
  label: "none" | "low" | "moderate" | "high" | "critical";
  color: string;
  action: string;
} {
  if (score === 0) return { label: "none", color: "#10b981", action: "No quantum exposure — refresh on normal lifecycle." };
  if (score <= 10) return { label: "low", color: "#84cc16", action: "Schedule replacement in normal refresh cycle." };
  if (score <= 50) return { label: "moderate", color: "#eab308", action: "Plan PQC migration in next 24 months." };
  if (score <= 200) return { label: "high", color: "#f97316", action: "Migrate in next 12 months. Begin hybrid TLS/IKE now." };
  return { label: "critical", color: "#ef4444", action: "Migrate immediately. Likely CNSA 2.0 violation." };
}

export function lookupAlgorithm(id: string): AlgorithmRow | undefined {
  return ALGORITHMS.find(a => a.id === id);
}

export function lookupAsset(type: OTAssetType): OTAssetTemplate | undefined {
  return OT_ASSETS.find(a => a.type === type);
}

// ── CycloneDX 1.6 cryptography model mapping ────────────────────────────────
// Maps our internal CryptoFamily taxonomy to the CycloneDX 1.6 controlled
// vocabulary for `cryptoProperties.algorithmProperties`.
//
// Reference: https://cyclonedx.org/docs/1.6/json/#components_items_cryptoProperties

export const CYCLONEDX_PRIMITIVE: Record<CryptoFamily, string> = {
  "asymmetric-encryption": "pke",
  "key-exchange": "key-agree",
  "digital-signature": "signature",
  "symmetric-cipher": "block-cipher",
  "hash": "hash",
  "mac": "mac",
};

export const CYCLONEDX_FUNCTIONS: Record<CryptoFamily, string[]> = {
  "asymmetric-encryption": ["encrypt", "decrypt"],
  "key-exchange": ["keyderive"],
  "digital-signature": ["sign", "verify"],
  "symmetric-cipher": ["encrypt", "decrypt"],
  "hash": ["digest"],
  "mac": ["tag"],
};

/** NIST PQ security category (1–5) per ML-KEM/ML-DSA spec. 0 = broken. */
export function nistPqCategory(pqBits: number): number {
  if (pqBits >= 256) return 5;
  if (pqBits >= 192) return 3;
  if (pqBits >= 128) return 1;
  return 0;
}

/** Real OIDs for algorithms where one is well-defined. Omitted otherwise. */
export const ALGORITHM_OIDS: Record<string, string> = {
  "rsa-2048": "1.2.840.113549.1.1.1",
  "rsa-3072": "1.2.840.113549.1.1.1",
  "ecdsa-p256": "1.2.840.10045.4.3.2",
  "ecdsa-p384": "1.2.840.10045.4.3.3",
  "ed25519": "1.3.101.112",
  "x25519": "1.3.101.110",
  "aes-128": "2.16.840.1.101.3.4.1.2",
  "aes-192": "2.16.840.1.101.3.4.1.22",
  "aes-256": "2.16.840.1.101.3.4.1.42",
  "sha-1": "1.3.14.3.2.26",
  "sha-256": "2.16.840.1.101.3.4.2.1",
  "sha-384": "2.16.840.1.101.3.4.2.2",
  "sha3-256": "2.16.840.1.101.3.4.2.8",
  "md5": "1.2.840.113549.2.5",
  "3des": "1.2.840.113549.3.7",
  "hmac-sha256": "1.2.840.113549.2.9",
};
