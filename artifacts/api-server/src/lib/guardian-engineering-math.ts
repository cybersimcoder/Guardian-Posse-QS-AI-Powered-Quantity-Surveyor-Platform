import { z } from "zod";

const SCALE = 1_000_000n;
const decimal = z.string().max(20).regex(/^-?(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/);
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/);
function fixed(value: string): bigint {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const result = BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, "0"));
  return negative ? -result : result;
}
const constraint = z.object({
  id: identifier,
  unit: identifier,
  terms: z.array(z.object({ metric: identifier, coefficient: decimal }).strict()).min(1).max(32),
  min: decimal,
  max: decimal,
}).strict().refine(value => !decimal.safeParse(value.min).success || !decimal.safeParse(value.max).success ||
  fixed(value.min) <= fixed(value.max), "min must not exceed max");

/** Exact fixed-point linear constraints; no expression evaluator or external I/O. */
export const engineeringMathRulesSchema = z.array(z.object({
  toolId: z.literal("echo.record"),
  action: z.literal("record"),
  constraints: z.array(constraint).min(1).max(32),
}).strict()).max(32);
export type EngineeringMathRule = z.infer<typeof engineeringMathRulesSchema>[number];
const measurement = z.object({ value: decimal, unit: identifier }).strict();

export function checkEngineeringMath(
  rules: unknown, toolId: string, action: string, payload: unknown,
): { allowed: boolean; reason: string; constraintId?: string } {
  if (rules === undefined) return { allowed: true, reason: "legacy_policy_math_not_required" };
  const parsed = engineeringMathRulesSchema.safeParse(rules);
  if (!parsed.success) return { allowed: false, reason: "invalid_engineering_math_policy" };
  const matching = parsed.data.filter(rule => rule.toolId === toolId && rule.action === action);
  if (!matching.length) return { allowed: false, reason: "engineering_math_action_not_scoped" };
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { allowed: false, reason: "engineering_measurements_required" };
  }
  const values = (payload as Record<string, unknown>).measurements;
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return { allowed: false, reason: "engineering_measurements_required" };
  }
  for (const rule of matching) for (const bound of rule.constraints) {
    let total = 0n;
    for (const term of bound.terms) {
      const value = measurement.safeParse(Object.hasOwn(values, term.metric)
        ? (values as Record<string, unknown>)[term.metric] : undefined);
      if (!value.success || value.data.unit !== bound.unit) {
        return { allowed: false, reason: "engineering_measurement_or_unit_invalid", constraintId: bound.id };
      }
      // Products retain all twelve decimal places; never round before comparing.
      total += fixed(value.data.value) * fixed(term.coefficient);
    }
    if (total < fixed(bound.min) * SCALE || total > fixed(bound.max) * SCALE) {
      return { allowed: false, reason: "engineering_constraint_violated", constraintId: bound.id };
    }
  }
  return { allowed: true, reason: "exact_fixed_point_constraints_satisfied" };
}
