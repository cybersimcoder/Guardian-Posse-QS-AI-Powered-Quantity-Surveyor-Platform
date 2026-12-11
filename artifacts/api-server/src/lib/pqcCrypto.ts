// ─── Post-quantum crypto primitives & FIPS-ready provider seam (NIST FIPS 203/204) ─
//
// Real ML-KEM-768 (FIPS 203, key encapsulation) and ML-DSA-65 (FIPS 204,
// digital signature) primitives behind a pluggable, fail-closed provider seam.
//
// Built-in providers:
//   * "noble-js" (default): @noble/post-quantum pure-JS implementation.
//     Implements the exact NIST FIPS 203/204 algorithms, but is NOT a
//     CMVP-validated FIPS 140-3 cryptographic module (fipsValidatedCapable: false).
//   * "node-openssl-pqc": native node:crypto OpenSSL 3.5+ ML-KEM-768 / ML-DSA-65
//     adapter (requires Node 24.7+ with OpenSSL 3.5+ PQC key types). Reports
//     fipsValidatedCapable: true ONLY when the linked OpenSSL provider is
//     actively operating in FIPS mode (crypto.getFips() === 1).
//   * Custom / HSM / KMS providers can be registered via registerPqcProvider()
//     so an enterprise CMVP-validated FIPS 140-3 module plugs in with zero
//     caller changes.
//
// HONEST SCOPE — what this is and is NOT:
//   * Algorithm compliance (NIST FIPS 203 / 204) is NOT CMVP module validation.
//   * Requesting PQC_PROVIDER=node-openssl-pqc on a runtime without native
//     OpenSSL PQC support fails closed (never silently downgrades to noble-js).
//   * Setting ENCLAVE_REQUIRE_FIPS_PQC=1 fails closed unless the active PQC
//     provider reports fipsValidatedCapable: true.

import crypto from "node:crypto";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

export const PQC_KEM_ALG = "ML-KEM-768" as const;
export const PQC_SIG_ALG = "ML-DSA-65" as const;

export interface KemKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface SigKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface KemEncapResult {
  /** Ciphertext to send to the key-pair owner. */
  cipherText: Uint8Array;
  /** Shared secret derived by the encapsulating party. */
  sharedSecret: Uint8Array;
}

export interface PqcProvider {
  readonly id: string;
  readonly label: string;
  /**
   * True only when this provider delegates PQC primitives to a FIPS-mode native
   * OpenSSL provider or an externally registered FIPS 140-3 HSM/KMS module.
   * Never implies CMVP certification on its own (see cmvpValidated: false).
   */
  readonly fipsValidatedCapable: boolean;
  kemGenerateKeyPair(seed?: Uint8Array): KemKeyPair;
  kemEncapsulate(recipientPublicKey: Uint8Array): KemEncapResult;
  kemDecapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array;
  sigGenerateKeyPair(seed?: Uint8Array): SigKeyPair;
  sigSign(message: Uint8Array, secretKey: Uint8Array): Uint8Array;
  sigVerify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean;
}

export interface PqcProviderAttestation {
  providerId: string;
  providerLabel: string;
  algorithms: readonly [typeof PQC_KEM_ALG, typeof PQC_SIG_ALG];
  nativeOpenSslPqcAvailable: boolean;
  fipsPqcRequested: boolean;
  fipsValidatedCapable: boolean;
  /** Always false: software cannot self-assert CMVP FIPS 140-3 validation. */
  cmvpValidated: false;
  note: string;
}

export class PqcProviderPolicyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PqcProviderPolicyError";
    this.code = code;
  }
}

const TRUTHY = new Set(["1", "true", "yes", "on"]);

export function isFipsPqcRequired(): boolean {
  const v = (process.env.ENCLAVE_REQUIRE_FIPS_PQC ?? "").trim().toLowerCase();
  return TRUTHY.has(v);
}

const noblePqcProvider: PqcProvider = {
  id: "noble-js",
  label: "@noble/post-quantum (pure-JS NIST FIPS 203/204)",
  fipsValidatedCapable: false,
  kemGenerateKeyPair(seed?: Uint8Array): KemKeyPair {
    const kp = seed ? ml_kem768.keygen(seed) : ml_kem768.keygen();
    return { publicKey: kp.publicKey, secretKey: kp.secretKey };
  },
  kemEncapsulate(recipientPublicKey: Uint8Array): KemEncapResult {
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(recipientPublicKey);
    return { cipherText, sharedSecret };
  },
  kemDecapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
    return ml_kem768.decapsulate(cipherText, secretKey);
  },
  sigGenerateKeyPair(seed?: Uint8Array): SigKeyPair {
    const kp = seed ? ml_dsa65.keygen(seed) : ml_dsa65.keygen();
    return { publicKey: kp.publicKey, secretKey: kp.secretKey };
  },
  sigSign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
    return ml_dsa65.sign(message, secretKey);
  },
  sigVerify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
    try {
      return ml_dsa65.verify(signature, message, publicKey);
    } catch {
      return false;
    }
  },
};

let cachedNativeSupport: boolean | null = null;

/**
 * Probe once whether this Node/OpenSSL runtime natively supports ML-DSA-65 and
 * ML-KEM-768 in node:crypto (Node 24.7+ linked against OpenSSL 3.5+).
 */
export function isNativeOpenSslPqcAvailable(): boolean {
  if (cachedNativeSupport !== null) return cachedNativeSupport;
  try {
    const c = crypto as unknown as Record<string, unknown>;
    if (typeof c.encapsulate !== "function" || typeof c.decapsulate !== "function") {
      cachedNativeSupport = false;
      return false;
    }
    (crypto.generateKeyPairSync as unknown as (t: string) => unknown)("ml-dsa-65");
    (crypto.generateKeyPairSync as unknown as (t: string) => unknown)("ml-kem-768");
    cachedNativeSupport = true;
  } catch {
    cachedNativeSupport = false;
  }
  return cachedNativeSupport;
}

function createNodeOpenSslPqcProvider(): PqcProvider {
  if (!isNativeOpenSslPqcAvailable()) {
    throw new PqcProviderPolicyError(
      "PQC_NATIVE_OPENSSL_UNAVAILABLE",
      `PQC_PROVIDER=node-openssl-pqc requested, but Node ${process.version} (OpenSSL ${process.versions.openssl ?? "unknown"}) does not expose native ml-dsa-65/ml-kem-768 in node:crypto (requires Node 24.7+ / OpenSSL 3.5+). Refusing to fall back to pure-JS.`,
    );
  }
  const fipsActive = (() => {
    try { return typeof crypto.getFips === "function" && crypto.getFips() === 1; }
    catch { return false; }
  })();
  const c = crypto as unknown as {
    generateKeyPairSync(type: string): { publicKey: crypto.KeyObject; privateKey: crypto.KeyObject };
    encapsulate(key: crypto.KeyObject): { ciphertext: Buffer; sharedKey: Buffer };
    decapsulate(key: crypto.KeyObject, ciphertext: Uint8Array): Buffer;
  };
  return {
    id: "node-openssl-pqc",
    label: `node:crypto OpenSSL ${process.versions.openssl ?? "3.5+"} PQC`,
    fipsValidatedCapable: fipsActive,
    kemGenerateKeyPair(): KemKeyPair {
      const kp = c.generateKeyPairSync("ml-kem-768");
      return {
        publicKey: new Uint8Array(kp.publicKey.export({ type: "spki", format: "der" })),
        secretKey: new Uint8Array(kp.privateKey.export({ type: "pkcs8", format: "der" })),
      };
    },
    kemEncapsulate(recipientPublicKey: Uint8Array): KemEncapResult {
      const key = crypto.createPublicKey({ key: Buffer.from(recipientPublicKey), format: "der", type: "spki" });
      const { ciphertext, sharedKey } = c.encapsulate(key);
      return { cipherText: new Uint8Array(ciphertext), sharedSecret: new Uint8Array(sharedKey) };
    },
    kemDecapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
      const key = crypto.createPrivateKey({ key: Buffer.from(secretKey), format: "der", type: "pkcs8" });
      return new Uint8Array(c.decapsulate(key, cipherText));
    },
    sigGenerateKeyPair(): SigKeyPair {
      const kp = c.generateKeyPairSync("ml-dsa-65");
      return {
        publicKey: new Uint8Array(kp.publicKey.export({ type: "spki", format: "der" })),
        secretKey: new Uint8Array(kp.privateKey.export({ type: "pkcs8", format: "der" })),
      };
    },
    sigSign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
      const key = crypto.createPrivateKey({ key: Buffer.from(secretKey), format: "der", type: "pkcs8" });
      return new Uint8Array(crypto.sign(null, Buffer.from(message), key));
    },
    sigVerify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
      try {
        const key = crypto.createPublicKey({ key: Buffer.from(publicKey), format: "der", type: "spki" });
        return crypto.verify(null, Buffer.from(message), key, Buffer.from(signature));
      } catch {
        return false;
      }
    },
  };
}

const registeredProviders = new Map<string, PqcProvider>();
let activeRegisteredId: string | null = null;

/**
 * Register a custom PQC provider (e.g., FIPS 140-3 HSM/KMS or PKCS#11 adapter).
 * Set activate=true to make it the active provider unless PQC_PROVIDER overrides it.
 */
export function registerPqcProvider(provider: PqcProvider, activate = true): void {
  registeredProviders.set(provider.id, provider);
  if (activate) activeRegisteredId = provider.id;
}

/** Reset custom registrations and cached probe state (tests only). */
export function resetPqcProviderForTests(): void {
  registeredProviders.clear();
  activeRegisteredId = null;
  cachedNativeSupport = null;
}

/** Resolve the active PQC provider. Fails closed if PQC_PROVIDER is unknown or unavailable. */
export function getActivePqcProvider(): PqcProvider {
  const configured = (process.env.PQC_PROVIDER ?? "").trim();
  if (configured) {
    if (configured === "noble-js") return noblePqcProvider;
    if (configured === "node-openssl-pqc") return createNodeOpenSslPqcProvider();
    const custom = registeredProviders.get(configured);
    if (custom) return custom;
    throw new PqcProviderPolicyError(
      "PQC_PROVIDER_UNKNOWN",
      `PQC_PROVIDER="${configured}" is not registered. Refusing to fall back to pure-JS.`,
    );
  }
  if (activeRegisteredId) {
    const custom = registeredProviders.get(activeRegisteredId);
    if (custom) return custom;
  }
  return noblePqcProvider;
}

/**
 * Fail-closed FIPS PQC policy gate. When ENCLAVE_REQUIRE_FIPS_PQC is set,
 * refuse to operate over non-FIPS pure-JS PQC primitives.
 */
export function assertPqcFipsPolicy(): void {
  const provider = getActivePqcProvider();
  if (isFipsPqcRequired() && !provider.fipsValidatedCapable) {
    throw new PqcProviderPolicyError(
      "FIPS_PQC_REQUIRED_NOT_ACTIVE",
      `ENCLAVE_REQUIRE_FIPS_PQC is set, but active PQC provider "${provider.id}" is not FIPS-module-backed (fipsValidatedCapable=false). Configure a FIPS-enabled OpenSSL 3.5+ runtime or register a FIPS 140-3 HSM/KMS provider, or unset ENCLAVE_REQUIRE_FIPS_PQC.`,
    );
  }
}

export function pqcProviderAttestation(): PqcProviderAttestation {
  const nativeAvailable = isNativeOpenSslPqcAvailable();
  let provider: PqcProvider;
  try {
    provider = getActivePqcProvider();
  } catch {
    provider = noblePqcProvider;
  }
  return {
    providerId: provider.id,
    providerLabel: provider.label,
    algorithms: [PQC_KEM_ALG, PQC_SIG_ALG],
    nativeOpenSslPqcAvailable: nativeAvailable,
    fipsPqcRequested: isFipsPqcRequired(),
    fipsValidatedCapable: provider.fipsValidatedCapable,
    cmvpValidated: false,
    note: provider.fipsValidatedCapable
      ? `PQC primitives (${PQC_KEM_ALG}/${PQC_SIG_ALG}) are routed through FIPS-capable provider "${provider.id}". CMVP certificate validation still depends on the operator's validated host module/HSM.`
      : `PQC primitives (${PQC_KEM_ALG}/${PQC_SIG_ALG}) implement NIST FIPS 203/204 via "${provider.id}", which is NOT a CMVP-validated FIPS 140-3 module. Plug in a FIPS-enabled OpenSSL 3.5+ runtime (Node 24.7+) or a FIPS 140-3 HSM/KMS provider via registerPqcProvider().`,
  };
}

/** Generate a fresh ML-KEM-768 key encapsulation key pair. */
export function kemGenerateKeyPair(seed?: Uint8Array): KemKeyPair {
  return getActivePqcProvider().kemGenerateKeyPair(seed);
}

/** Encapsulate a fresh shared secret against a recipient's ML-KEM-768 public key. */
export function kemEncapsulate(recipientPublicKey: Uint8Array): KemEncapResult {
  return getActivePqcProvider().kemEncapsulate(recipientPublicKey);
}

/** Recover the shared secret from a ciphertext using the recipient's secret key. */
export function kemDecapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return getActivePqcProvider().kemDecapsulate(cipherText, secretKey);
}

/** Generate a fresh ML-DSA-65 signing key pair. */
export function sigGenerateKeyPair(seed?: Uint8Array): SigKeyPair {
  return getActivePqcProvider().sigGenerateKeyPair(seed);
}

/** Sign a message with ML-DSA-65. Returns the raw signature bytes. */
export function sigSign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return getActivePqcProvider().sigSign(message, secretKey);
}

/** Verify an ML-DSA-65 signature. Never throws — returns false on any malformed input. */
export function sigVerify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
  try {
    return getActivePqcProvider().sigVerify(message, signature, publicKey);
  } catch {
    return false;
  }
}

export function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export function fromHex(hex: string): Uint8Array {
  return new Uint8Array(Buffer.from(hex, "hex"));
}
