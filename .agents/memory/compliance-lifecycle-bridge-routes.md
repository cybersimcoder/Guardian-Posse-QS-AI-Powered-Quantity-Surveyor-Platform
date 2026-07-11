---
name: Compliance lifecycle bridge routes
description: HOR/MRR/AAR/CLC routes — reviewer ID, zod gotchas, req.params typing
---

## Routes
- `POST /api/oversight/:runId` → humanOversightReceipt service (HOR, PCM-XLI)
- `POST /api/monitoring-review` → monitoringReviewReceipt service (MRR, PCM-XLII)  
- `POST /api/accountability` → accountabilityReceipt service (AAR, PCM-XLIII)
- CLC (PCM-XLIV) generated automatically after each HOR via generateComplianceLifecycleReceipt()

All mounted under protectedRouter in routes/index.ts at paths above.

## Gotchas caught during this sprint

**Reviewer ID**: Use `getUserEmail(req)` from `middleware/security.ts` (returns `string | null`).
Do NOT use Clerk-style `(req as any).auth?.user?.primaryEmailAddress?.emailAddress` — that's the wrong auth system.

**zod v4 z.record()**: Requires 2 arguments: `z.record(z.string(), z.unknown())`. Single-arg form is an error.

**Express req.params typing**: In this codebase's TypeScript setup, `req.params.foo` resolves as `string | string[]` — always cast: `String(req.params.runId)` before passing to service functions.

**Why:** All three are silent-fail or type-error traps that aren't obvious from reading the code alone.
