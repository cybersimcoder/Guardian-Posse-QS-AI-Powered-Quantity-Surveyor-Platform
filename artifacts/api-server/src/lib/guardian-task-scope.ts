import { z } from "zod";

const identifier = z.string().min(1).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/);
export const taskResourceRulesSchema = z.array(z.object({
  agentId: identifier,
  toolId: z.literal("echo.record"),
  action: z.literal("record"),
  taskId: identifier,
  resourceIds: z.array(identifier).min(1).max(100),
}).strict()).max(100);
export type TaskResourceRule = z.infer<typeof taskResourceRulesSchema>[number];

/** Qualification predicate only. Does not read resources or authorize host effects. */
export function matchesTaskResourceScope(
  rules: TaskResourceRule[] | undefined,
  agentId: string, toolId: string, action: string, payload: unknown,
): boolean {
  // An omitted field retains the documented legacy validation-only contract.
  if (rules === undefined) return true;
  const parsed = taskResourceRulesSchema.safeParse(rules);
  if (!parsed.success || !payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const { taskId, resourceId } = payload as Record<string, unknown>;
  if (!identifier.safeParse(taskId).success || !identifier.safeParse(resourceId).success) return false;
  return parsed.data.some(rule => rule.agentId === agentId && rule.toolId === toolId &&
    rule.action === action && rule.taskId === taskId && rule.resourceIds.includes(resourceId as string));
}