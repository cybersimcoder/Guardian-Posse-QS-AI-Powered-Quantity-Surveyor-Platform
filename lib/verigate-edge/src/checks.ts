import {
  canonicalize,
  sha256hex,
  type CheckResult,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";
import type { FieldPredicate, VerifierConfig } from "./registry.js";

/**
 * The deterministic edge checks, run in order. Each returns a CheckResult.
 * No LLM, no network — pure functions over the envelope and the local config.
 */

/** 1. Codebook id/version match against the locally-provisioned registry. */
export function checkCodebook(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.codebooks[env.codebook.id];
  if (!spec) {
    return {
      checkId: "codebook.id",
      passed: false,
      severity: "hard",
      detail: `unknown codebook id "${env.codebook.id}"`,
      observed: env.codebook.id,
      expected: Object.keys(cfg.codebooks),
    };
  }
  if (!spec.versions.includes(env.codebook.version)) {
    return {
      checkId: "codebook.version",
      passed: false,
      severity: "soft",
      detail: `codebook version "${env.codebook.version}" not in accepted set — possible drift`,
      observed: env.codebook.version,
      expected: spec.versions,
    };
  }
  return { checkId: "codebook.match", passed: true, severity: "info" };
}

/** 2. Schema/protocol validity: known schema, required fields, correct types. */
export function checkSchema(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  if (!spec) {
    return {
      checkId: "schema.id",
      passed: false,
      severity: "hard",
      detail: `unknown schema "${env.schemaId}"`,
      observed: env.schemaId,
      expected: Object.keys(cfg.schemas),
    };
  }
  const missing = spec.requiredFields.filter((f) => !(f in env.data));
  if (missing.length > 0) {
    return {
      checkId: "schema.required",
      passed: false,
      severity: "hard",
      detail: `missing required field(s): ${missing.join(", ")}`,
      observed: Object.keys(env.data),
      expected: spec.requiredFields,
    };
  }
  for (const [key, value] of Object.entries(env.data)) {
    const fieldSpec = spec.fields[key];
    if (!fieldSpec) continue; // unknown extra fields are tolerated here
    if (typeof value !== fieldSpec.type) {
      return {
        checkId: "schema.type",
        passed: false,
        severity: "hard",
        detail: `field "${key}" expected ${fieldSpec.type}, got ${typeof value}`,
        observed: typeof value,
        expected: fieldSpec.type,
      };
    }
  }
  return { checkId: "schema.valid", passed: true, severity: "info" };
}

/** 3. Value range / physics sanity for numeric fields. */
export function checkRanges(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  if (!spec) return { checkId: "range.skip", passed: true, severity: "info" };
  for (const [key, value] of Object.entries(env.data)) {
    const fieldSpec = spec.fields[key];
    if (!fieldSpec || fieldSpec.type !== "number" || typeof value !== "number") {
      continue;
    }
    const belowMin = fieldSpec.min !== undefined && value < fieldSpec.min;
    const aboveMax = fieldSpec.max !== undefined && value > fieldSpec.max;
    if (belowMin || aboveMax || Number.isNaN(value) || !Number.isFinite(value)) {
      return {
        checkId: "range.bounds",
        passed: false,
        severity: fieldSpec.rangeSeverity ?? "hard",
        detail: `field "${key}"=${value} outside [${fieldSpec.min ?? "-∞"}, ${fieldSpec.max ?? "∞"}]`,
        observed: value,
        expected: { min: fieldSpec.min, max: fieldSpec.max },
      };
    }
  }
  return { checkId: "range.ok", passed: true, severity: "info" };
}

/** 4. Codebook-consistency / drift: decoded size within the expected window. */
export function checkDrift(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  if (!spec?.expectedBytes || env.decodedBytes === undefined) {
    return { checkId: "drift.skip", passed: true, severity: "info" };
  }
  const { min, max } = spec.expectedBytes;
  if (env.decodedBytes < min || env.decodedBytes > max) {
    return {
      checkId: "drift.size",
      passed: false,
      severity: "soft",
      detail: `decoded size ${env.decodedBytes}B outside expected [${min}, ${max}]B — possible codebook drift`,
      observed: env.decodedBytes,
      expected: { min, max },
    };
  }
  return { checkId: "drift.ok", passed: true, severity: "info" };
}

/**
 * 5. Silent-corruption check: if the payload carries a self-checksum, recompute
 * it (SHA-256 over the canonicalized data minus the checksum field) and compare.
 * Absent checksum ⇒ informational (cannot verify), not a failure.
 */
export function checkCorruption(env: PayloadEnvelope): CheckResult {
  const claimed = env.data["checksum"];
  if (typeof claimed !== "string") {
    return {
      checkId: "corruption.nochecksum",
      passed: true,
      severity: "info",
      detail: "no self-checksum present; integrity not independently verifiable",
    };
  }
  const { checksum: _omit, ...rest } = env.data as Record<string, unknown>;
  const computed = sha256hex(canonicalize(rest));
  if (computed !== claimed) {
    return {
      checkId: "corruption.checksum",
      passed: false,
      severity: "hard",
      detail: "self-checksum mismatch — silent corruption or tampering",
      observed: claimed.slice(0, 16),
      expected: computed.slice(0, 16),
    };
  }
  return { checkId: "corruption.ok", passed: true, severity: "info" };
}

/** Evaluate a relational predicate over a single decoded field. */
function evalPredicate(
  data: Record<string, unknown>,
  p: FieldPredicate,
): boolean {
  const v = data[p.field];
  if (p.op === "eq") return v === p.value;
  if (p.op === "ne") return v !== p.value;
  if (typeof v !== "number" || typeof p.value !== "number") return false;
  switch (p.op) {
    case "lt":
      return v < p.value;
    case "lte":
      return v <= p.value;
    case "gt":
      return v > p.value;
    case "gte":
      return v >= p.value;
    default:
      return false;
  }
}

/**
 * 6. Cross-field protocol/telemetry consistency. Evaluates the schema's
 * declarative consistency rules: a rule fails when its antecedent (`if`) holds
 * but its consequent (`then`) does not — an impossible *combination* of fields
 * that the per-field range checks accept individually. Returns the first
 * violation. No schema / no rules ⇒ informational skip.
 */
export function checkConsistency(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const rules = cfg.schemas[env.schemaId]?.consistencyRules;
  if (!rules || rules.length === 0) {
    return { checkId: "consistency.skip", passed: true, severity: "info" };
  }
  for (const rule of rules) {
    if (!evalPredicate(env.data, rule.if)) continue;
    if (!evalPredicate(env.data, rule.then)) {
      return {
        checkId: rule.id,
        passed: false,
        severity: rule.severity,
        detail: rule.detail,
        observed: {
          [rule.if.field]: env.data[rule.if.field],
          [rule.then.field]: env.data[rule.then.field],
        },
        expected: rule.then,
      };
    }
  }
  return { checkId: "consistency.ok", passed: true, severity: "info" };
}

/** Run all checks in canonical order. */
export function runChecks(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult[] {
  return [
    checkCodebook(env, cfg),
    checkSchema(env, cfg),
    checkRanges(env, cfg),
    checkDrift(env, cfg),
    checkCorruption(env),
    checkConsistency(env, cfg),
  ];
}
