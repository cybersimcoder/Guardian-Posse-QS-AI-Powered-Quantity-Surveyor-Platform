/**
 * @workspace/verigate-sdk-kit
 *
 * Customer integration layer for the VeriGate attestation gate.
 *
 * PURPOSE
 * ───────
 * Lets a customer wire their own codebook — and, crucially, their own
 * Codeword Round-Trip Attestation (CRTA) scheme — into the VeriGate gate
 * WITHOUT overwriting their existing process.
 *
 * DESIGN CONTRACT
 * ───────────────
 * 1. VeriGate runs its standard checks (codebook, schema, range, drift,
 *    corruption) on every payload.  These checks are ADDITIVE — they do not
 *    replace the customer's authentication chain.
 *
 * 2. If the customer supplies a `CustomerCrtaProvider`, VeriGate calls
 *    `verifyTag()` alongside its own checks.  The customer's result is
 *    returned in `CustomerVerifyResult.customerCrta` — distinct from the
 *    VeriGate receipt — so both can be inspected independently.
 *
 * 3. `combinedVerdict` is the worst of the VeriGate verdict and the
 *    customer CRTA result.  Neither can mask the other's failures.
 *
 * 4. If `verifyTag()` returns `null`, the customer defers to VeriGate's
 *    HMAC-SHA256 CRTA (if a key is registered) or accepts a soft
 *    "no-attestation" result.
 *
 * 5. The customer's codebook is registered in the VeriGate config so the
 *    `codebook.id` hard check passes.  All other DEFAULT_CONFIG checks
 *    (schema, range, consistency) remain active unless the customer supplies
 *    additional schema overrides.
 *
 * STRICT-HONESTY
 * ──────────────
 * This layer is a thin adapter — it does not add new cryptographic guarantees
 * beyond what VeriGate's checks already provide.  A customer CRTA that always
 * returns { passed: true } will set combinedVerdict to the VeriGate verdict.
 * The SDK does not validate the quality of the customer's CRTA implementation.
 */

import {
  verifyPayload,
  DEFAULT_CONFIG,
  type VerifierConfig,
  type SchemaSpec,
  type CodebookSpec,
  type ConsistencyRule,
  type VerifyResult,
} from "@workspace/verigate-edge";
import type { PayloadEnvelope, Verdict } from "@workspace/verigate-contract";

// ── Customer interfaces ───────────────────────────────────────────────────────

/**
 * A customer's Codeword Round-Trip Attestation scheme.
 *
 * Implement this interface if your NeurPac deployment already has an
 * in-house CRTA: e.g. an HSM-backed HMAC, a PKI signature, or a
 * hardware-root-of-trust attestation.
 *
 * VeriGate will call `verifyTag()` for each frame and report the result
 * alongside (not instead of) its own checks.
 */
export interface CustomerCrtaProvider {
  /** Display name used in attestation receipts and audit logs. */
  providerName: string;

  /**
   * Key identifier the customer stamped on their codewords.
   * Used for traceability in `CustomerCrtaResult.keyId`.
   */
  keyId: string;

  /**
   * Verify a codeword tag using the customer's own scheme.
   *
   * Parameters mirror the VeriGate CRTA inputs exactly so the customer can
   * pass them to any existing verification function without adapting the
   * call site.
   *
   * Return values:
   *   `{ passed: true,  detail: "..." }` — tag authenticated; detail is logged.
   *   `{ passed: false, detail: "..." }` — tag failed; combinedVerdict → "rejected".
   *   `null`                             — defer to VeriGate's HMAC-SHA256 CRTA
   *                                        (requires `verigateCrtaKey` in config).
   */
  verifyTag(params: {
    tag: string;
    bits: string;
    sequence: number;
    prevTag?: string;
    codebookId: string;
    codebookVersion: string;
  }): { passed: boolean; detail: string } | null;
}

/**
 * Customer codebook registration.
 *
 * The `id` and `versions` are registered in the VeriGate `VerifierConfig`
 * so the `codebook.id` hard check passes for payloads using this codebook.
 */
export interface CustomerCodebookConfig {
  /** The codebook identifier stamped on payloads (e.g. "cust-nrp-ais-v2"). */
  id: string;
  /**
   * Accepted version string(s). Pass an array to accept multiple versions
   * during a rolling upgrade window.
   */
  versions: string | string[];
}

/**
 * Full customer SDK configuration, passed to `verifyWithCustomerSdk()`.
 */
export interface CustomerSdkConfig {
  /**
   * Customer's codebook registration (required).
   * Registered alongside (not replacing) the default AtomBeam codebooks
   * unless `replaceDefaultCodebooks` is true.
   */
  codebook: CustomerCodebookConfig;

  /**
   * Customer's CRTA implementation (optional).
   * If absent: `codeword.roundtrip` produces a soft "no-attestation" result
   * (not a fake pass) unless `verigateCrtaKey` is supplied.
   */
  crta?: CustomerCrtaProvider;

  /**
   * Additional telemetry schemas the customer's codebook produces.
   * Merged with (and overriding) DEFAULT_CONFIG schemas.
   * Key = schemaId string (e.g. "customer.ais.position").
   */
  additionalSchemas?: Record<string, SchemaSpec>;

  /**
   * Additional cross-field consistency rules for the customer's schema.
   * Applied after the built-in rules.
   */
  additionalRules?: ConsistencyRule[];

  /**
   * Set to true to REPLACE the default codebook registry entirely.
   * Use this when the customer's deployment does not use AtomBeam's
   * standard nrp-link16 / nrp-uas-isr codebooks.
   * Default: false (customer codebook is added alongside defaults).
   */
  replaceDefaultCodebooks?: boolean;

  /**
   * Optional VeriGate HMAC-SHA256 key for customers who want BOTH their
   * own CRTA AND VeriGate's built-in CRTA on the same stream.
   * Typically left absent when a `crta` provider is supplied.
   */
  verigateCrtaKey?: { keyId: string; key: string };
}

// ── Result types ─────────────────────────────────────────────────────────────

/**
 * The customer's own CRTA result, reported alongside the VeriGate receipt.
 */
export interface CustomerCrtaResult {
  /** Customer's CRTA provider name (from `CustomerCrtaProvider.providerName`). */
  providerName: string;
  /** Key identifier used during verification. */
  keyId: string;
  /** Whether the customer's CRTA accepted the tag. */
  passed: boolean;
  /** Human-readable detail from `verifyTag()`. */
  detail: string;
  /**
   * Combined verdict: worst of the VeriGate receipt verdict and this result.
   *
   * Rules:
   *   - If customer CRTA fails → "rejected" (customer owns the key; tag failure
   *     is a hard integrity event regardless of VeriGate's other checks).
   *   - Otherwise → the VeriGate verdict (which may be "caveated" or "verified").
   */
  combinedVerdict: Verdict;
}

/**
 * Extends the standard VeriGate `VerifyResult` with the customer's CRTA.
 */
export interface CustomerVerifyResult extends VerifyResult {
  /**
   * Customer CRTA result.
   * Present only when `CustomerSdkConfig.crta` was supplied AND `verifyTag()`
   * did not return `null`.
   * Absent → check `receipt.checksRun` for the `codeword.*` entries.
   */
  customerCrta?: CustomerCrtaResult;
}

// ── Factory — build VerifierConfig from CustomerSdkConfig ────────────────────

/**
 * Build a `VerifierConfig` from a `CustomerSdkConfig`.
 *
 * Use this when you want to call `verifyPayload(env, config)` directly
 * (e.g. in a server-side pipeline) without the BYO-CRTA wrapper.
 * The returned config registers the customer's codebook so the hard
 * `codebook.id` check passes.
 */
export function buildCustomerConfig(
  sdkConfig: CustomerSdkConfig,
  base: VerifierConfig = DEFAULT_CONFIG,
): VerifierConfig {
  const versions = Array.isArray(sdkConfig.codebook.versions)
    ? sdkConfig.codebook.versions
    : [sdkConfig.codebook.versions];

  const codebookEntry: CodebookSpec = { versions };

  const codebooks: Record<string, CodebookSpec> = sdkConfig.replaceDefaultCodebooks
    ? { [sdkConfig.codebook.id]: codebookEntry }
    : { ...base.codebooks, [sdkConfig.codebook.id]: codebookEntry };

  const schemas: Record<string, SchemaSpec> = {
    ...base.schemas,
    ...(sdkConfig.additionalSchemas ?? {}),
  };

  // Only register a VeriGate HMAC key if explicitly provided.
  // If the customer supplies their own CRTA, we leave codewordKeys empty for
  // the customer's keyId — so VeriGate's codeword.roundtrip check produces a
  // soft "no-key" result rather than trying HMAC-SHA256 against non-HMAC tags.
  const codewordKeys: Record<string, string> = {
    ...(base.codewordKeys ?? {}),
  };
  if (sdkConfig.verigateCrtaKey) {
    codewordKeys[sdkConfig.verigateCrtaKey.keyId] = sdkConfig.verigateCrtaKey.key;
  }
  // Remove the customer's keyId from VeriGate's key registry if they have
  // their own CRTA, so VeriGate doesn't attempt HMAC verification on it.
  if (sdkConfig.crta) {
    delete codewordKeys[sdkConfig.crta.keyId];
  }

  return { ...base, codebooks, schemas, codewordKeys, vts: base.vts };
}

// ── Primary entry point ───────────────────────────────────────────────────────

/**
 * Verify a payload using the customer's codebook and optional CRTA.
 *
 * VeriGate's standard checks (schema, range, drift, corruption, codebook
 * version) run on every call.  If a `CustomerCrtaProvider` is supplied, its
 * `verifyTag()` is called separately and the result appears in
 * `CustomerVerifyResult.customerCrta`.
 *
 * @param env        The payload envelope to verify.
 * @param sdkConfig  Customer codebook + optional CRTA configuration.
 * @param baseConfig Base VeriGate config (defaults to DEFAULT_CONFIG).
 * @returns          Standard VerifyResult extended with optional CRTA result.
 *
 * @example
 * ```typescript
 * // Customer has their own HSM-backed CRTA
 * const result = verifyWithCustomerSdk(payload, {
 *   codebook: { id: "cust-nrp-ais", versions: ["2.1.0"] },
 *   crta: {
 *     providerName: "Customer HSM CRTA",
 *     keyId: "hsm-key-2025-001",
 *     verifyTag({ tag, bits, sequence, prevTag, codebookId, codebookVersion }) {
 *       // Call customer's own HSM verification function
 *       return hsmVerify(tag, { bits, sequence, prevTag,
 *                                codebookId, codebookVersion });
 *     },
 *   },
 * });
 *
 * // VeriGate checks (schema, range, corruption, etc.)
 * console.log(result.receipt.verdict);
 *
 * // Customer's own CRTA result — separate, not overwritten
 * console.log(result.customerCrta?.passed);
 *
 * // Combined verdict — worst of both
 * console.log(result.customerCrta?.combinedVerdict);
 * ```
 */
export function verifyWithCustomerSdk(
  env: PayloadEnvelope,
  sdkConfig: CustomerSdkConfig,
  baseConfig: VerifierConfig = DEFAULT_CONFIG,
): CustomerVerifyResult {
  const config = buildCustomerConfig(sdkConfig, baseConfig);
  const vgResult = verifyPayload(env, config);

  // No customer CRTA provided — return standard VeriGate result
  if (!sdkConfig.crta) {
    return vgResult;
  }

  // Extract codeword fields from the envelope (typed loosely for flexibility)
  const raw = env as Record<string, unknown>;
  const codeword = (raw["codeword"] as Record<string, unknown> | undefined) ?? {};

  const crtaParams = {
    tag:            String(codeword["tag"]    ?? ""),
    bits:           String(codeword["bits"]   ?? ""),
    sequence:       Number(codeword["sequence"] ?? 0),
    prevTag:        codeword["prevTag"] != null
                      ? String(codeword["prevTag"])
                      : undefined,
    codebookId:     env.codebook.id,
    codebookVersion: env.codebook.version,
  };

  const crtaRaw = sdkConfig.crta.verifyTag(crtaParams);

  // Customer deferred to VeriGate's CRTA — return standard result
  if (crtaRaw === null) {
    return vgResult;
  }

  // Customer CRTA ran — compute combined verdict
  const vgVerdict = vgResult.receipt.verdict;
  let combinedVerdict: Verdict = vgVerdict;
  if (!crtaRaw.passed) {
    // Customer CRTA failure is hard — tag forgery/substitution detected
    combinedVerdict = "rejected";
  }
  // If customer passed but VeriGate rejected, keep "rejected"
  // (vgVerdict is already "rejected" in that case)

  const customerCrta: CustomerCrtaResult = {
    providerName:    sdkConfig.crta.providerName,
    keyId:           sdkConfig.crta.keyId,
    passed:          crtaRaw.passed,
    detail:          crtaRaw.detail,
    combinedVerdict,
  };

  return { ...vgResult, customerCrta };
}

// ── Utility — build a passthrough CRTA for testing ───────────────────────────

/**
 * Create a no-op CRTA provider that defers all verification to VeriGate.
 * Useful for evaluating VeriGate checks only, during initial integration
 * before wiring the customer's real CRTA implementation.
 *
 * DO NOT use this in production — it provides no authentication.
 */
export function buildPassthroughCrta(label = "passthrough-eval"): CustomerCrtaProvider {
  return {
    providerName: label,
    keyId: "passthrough",
    verifyTag: () => null,  // always defer to VeriGate
  };
}

/**
 * Create a demo CRTA provider that mirrors VeriGate's HMAC-SHA256 scheme.
 * For integration testing when the customer does not yet have their CRTA
 * implemented but wants to exercise the BYO-CRTA path with a known-good result.
 *
 * Uses the DEMO_CODEWORD_KEY — non-FIPS, non-production.
 */
export async function buildDemoCrta(): Promise<CustomerCrtaProvider> {
  const { codewordTag } = await import("@workspace/verigate-contract");
  const { DEMO_CODEWORD_KEY, DEMO_CODEWORD_KEY_ID } =
    await import("@workspace/verigate-edge");

  return {
    providerName: "Demo-HMAC-SHA256 (non-FIPS)",
    keyId: DEMO_CODEWORD_KEY_ID,
    verifyTag({ tag, bits, sequence, prevTag, codebookId, codebookVersion }) {
      const expected = codewordTag(DEMO_CODEWORD_KEY, {
        codebookId,
        codebookVersion,
        bits,
        sequence,
        prevTag,
      });
      const passed = expected === tag;
      return {
        passed,
        detail: passed
          ? "DEMO HMAC-SHA256 tag verified (non-FIPS demo key)"
          : "DEMO HMAC-SHA256 tag mismatch — substituted or tampered codeword",
      };
    },
  };
}

// Re-export the types the customer needs to build a VerifierConfig directly
export type {
  VerifierConfig,
  SchemaSpec,
  CodebookSpec,
  ConsistencyRule,
  VerifyResult,
} from "@workspace/verigate-edge";
export type { PayloadEnvelope, AttestationReceipt, Verdict } from "@workspace/verigate-contract";
