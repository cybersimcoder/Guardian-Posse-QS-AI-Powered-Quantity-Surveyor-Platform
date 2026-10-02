import { describe, expect, it } from "vitest";
import { matchesTaskResourceScope, taskResourceRulesSchema } from "./guardian-task-scope.js";

const rules = [{ agentId: "agent-a", toolId: "echo.record" as const, action: "record" as const, taskId: "task-a", resourceIds: ["resource-a"] }];
const check = (payload: unknown, agent = "agent-a", tool = "echo.record", action = "record") =>
  matchesTaskResourceScope(rules, agent, tool, action, payload);
describe("Governor explicit task/resource qualification predicate", () => {
  it("allows only the exact server policy tuple", () => {
    expect(check({ taskId: "task-a", resourceId: "resource-a" })).toBe(true);
    for (const payload of [null, [], "resource-a", {}, { taskId: "other", resourceId: "resource-a" }, { taskId: "task-a", resourceId: "other" }, { taskId: "task-a", resourceId: "*" }]) expect(check(payload)).toBe(false);
    expect(check({ taskId: "task-a", resourceId: "resource-a" }, "other")).toBe(false);
    expect(check({ taskId: "task-a", resourceId: "resource-a" }, "agent-a", "hash.sha256", "hash")).toBe(false);
  });
  it("keeps omission legacy-only and an explicit empty grant set fail-closed", () => {
    expect(matchesTaskResourceScope(undefined, "a", "echo.record", "record", null)).toBe(true);
    expect(matchesTaskResourceScope([], "a", "echo.record", "record", null)).toBe(false);
    expect(matchesTaskResourceScope(null as any, "a", "echo.record", "record", null)).toBe(false);
  });
  it("rejects wildcard, oversized and incomplete policy grants", () => {
    expect(taskResourceRulesSchema.safeParse([{ ...rules[0], resourceIds: ["*"] }]).success).toBe(false);
    expect(taskResourceRulesSchema.safeParse([{ ...rules[0], resourceIds: [] }]).success).toBe(false);
    expect(taskResourceRulesSchema.safeParse(Array.from({ length: 101 }, () => rules[0])).success).toBe(false);
  });
});