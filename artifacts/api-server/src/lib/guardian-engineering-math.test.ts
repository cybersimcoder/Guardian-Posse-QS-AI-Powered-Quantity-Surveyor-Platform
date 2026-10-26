import { describe, expect, it } from "vitest";
import { checkEngineeringMath, engineeringMathRulesSchema } from "./guardian-engineering-math.js";

const rules = [{ toolId: "echo.record", action: "record", constraints: [{
  id: "combined-load", unit: "kN", terms: [
    { metric: "dead", coefficient: "1.2" }, { metric: "live", coefficient: "1.6" },
  ], min: "0", max: "100",
}] }];
const payload = (dead = "30", live = "40", unit = "kN") => ({
  measurements: { dead: { value: dead, unit }, live: { value: live, unit } },
});
const check = (value: unknown, policy: unknown = rules, tool = "echo.record") =>
  checkEngineeringMath(policy, tool, tool === "echo.record" ? "record" : "hash", value);
describe("policy-bound engineering math", () => {
  it("admits the exact boundary and denies a one-millionth excess", () => {
    expect(check(payload()).allowed).toBe(true);
    expect(check(payload("30", "40.000001"))).toMatchObject({
      allowed: false, reason: "engineering_constraint_violated", constraintId: "combined-load",
    });
  });
  it("does not round a sub-millionth product into the admissible interval", () => {
    const policy = [{ toolId: "echo.record", action: "record", constraints: [{
      id: "precision", unit: "kN", terms: [{ metric: "dead", coefficient: "0.000001" }],
      min: "0", max: "0",
    }] }];
    expect(check(payload("0.000001"), policy).allowed).toBe(false);
  });
  it.each(["NaN", "Infinity", "1e2", "0.0000001", "1000000000000", "", " 30", "01"])(
    "denies malformed or unbounded measurement %s", value => expect(check(payload(value)).allowed).toBe(false),
  );
  it("denies missing measurements, numeric coercion, incorrect units and claimed verification", () => {
    expect(check({ verified: true, measurements: {} }).allowed).toBe(false);
    expect(check(payload("30", "40", "N")).allowed).toBe(false);
    expect(check({ measurements: { dead: { value: 30, unit: "kN" } } }).allowed).toBe(false);
    expect(check(null).allowed).toBe(false);
  });
  it("denies an empty, malformed or unmatched policy instead of falling back", () => {
    expect(check(payload(), []).allowed).toBe(false);
    expect(check(payload(), {}, "hash.sha256").allowed).toBe(false);
    expect(check(payload(), rules, "hash.sha256").allowed).toBe(false);
    expect(engineeringMathRulesSchema.safeParse([{ ...rules[0], verified: true }]).success).toBe(false);
    expect(check(payload(), [{ ...rules[0], constraints: [{ ...rules[0].constraints[0], min: "101" }] }]).allowed).toBe(false);
  });
  it("requires every matching constraint, including negative coefficients and lower bounds", () => {
    const lower = { ...rules[0], constraints: [{ ...rules[0].constraints[0],
      terms: [{ metric: "dead", coefficient: "-1" }], min: "-29", max: "0" }] };
    expect(check(payload(), [...rules, lower]).allowed).toBe(false);
    expect(check(payload("29"), [...rules, lower]).allowed).toBe(true);
  });
  it("keeps omitted rules explicitly legacy, not mathematically qualified", () => {
    expect(checkEngineeringMath(undefined, "echo.record", "record", {})).toEqual({
      allowed: true, reason: "legacy_policy_math_not_required",
    });
  });
});
