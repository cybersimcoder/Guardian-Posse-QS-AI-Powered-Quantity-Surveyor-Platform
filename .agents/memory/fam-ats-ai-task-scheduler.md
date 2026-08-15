---
name: FAM-ATS AI Task Scheduler
description: GP-#2325–#2334; priority-queue Pi fleet task dispatcher with CRTA sealing; GP-NP-141; next GP-#2335.
---

# FAM-ATS — AI Task Scheduler (GP-#2325–#2334)

**Patent:** GP-NP-141 (pending)
**Next free GP#:** GP-#2335

## 10 Modules

| ID   | GP#      | Name                  | Route                            |
|------|----------|-----------------------|----------------------------------|
| ATSA | GP-#2325 | Task Registry         | GET /api/ats/task-types          |
| ATSB | GP-#2326 | Task Submission       | POST /api/ats/tasks              |
| ATSC | GP-#2327 | Scheduler Engine      | (internal, fires on submit)      |
| ATSD | GP-#2328 | Execution Dispatch    | POST /api/ats/tasks/:id/dispatch |
| ATSE | GP-#2329 | Progress Tracker      | POST /api/ats/progress           |
| ATSF | GP-#2330 | Result Ingestion      | POST /api/ats/result             |
| ATSG | GP-#2331 | Deadline Monitor      | POST /api/ats/monitor            |
| ATSH | GP-#2332 | Load Balancer Report  | GET /api/ats/load                |
| ATSI | GP-#2333 | Audit Trail           | GET /api/ats/audit               |
| ATSQ | GP-#2334 | Compliance Receipt    | GET /api/ats/receipt/:taskId     |

## Tables (runtime-bootstrapped via atsTableReady)
- `ats_task_types` — named task type definitions (capability, priority, deadline policy)
- `ats_tasks` — submitted task instances (status: queued→scheduled→dispatched→in-progress→completed|failed|overdue)
- `ats_executions` — one row per dispatch; holds progress_pct + result_crta
- `ats_audit` — CRTA-chained append-only log (prev_crta + crta_tag)

## Key patterns
- **Public router** (`atsPublicRouter`): spec, task-types (auto-seeds 8 defaults on first call), tasks (submit+auto-schedule), progress, result, load
- **Protected router** (`atsProtectedRouter`): admin task list, detail, dispatch, task-type create, executions, monitor, audit, receipt
- **ATSC auto-schedule**: on ATSB submit, schedulerPick() immediately assigns to best available LAP agent (lowest active load + matching capability). Falls back to "queued" if no agents online.
- **CRTA chain**: ats_audit table uses `_prevCrta` in-memory chain head, restored from DB on startup.
- **LAP integration**: dispatch also writes a lag_actions row (best-effort); result writes to lch_messages channel 'ats'.

## Files
- Route: `artifacts/api-server/src/routes/ats.ts`
- Smoke test: `artifacts/api-server/src/routes/ats.smoke.test.ts` (17 tests)
- UI page: `artifacts/guardian-qs/src/pages/AiTaskScheduler.tsx`
- Route wired in: `artifacts/api-server/src/routes/index.ts` lines ~494 (public) and ~499 (protected)
- guardian-qs route: `/ai-task-scheduler`

## Type quirks
- `loadMap` must be `new Map<string, number>(... as [string, number])` to avoid `load: {}` inference error
- Dual-path arrays `["/api/ats/tasks/:id", "/api-server/api/ats/tasks/:id"]` require `req.params["id"] as string` not `req.params.id`
- LapAgentRow + LoadRow + ScoredAgent + AgentLoadRow type aliases required for pool.query generics to propagate

**Why:** ATS is the orchestration layer above LAP — LAP registers Pi agents, ATS dispatches work to them. ATSC's auto-schedule fires on submit so tasks never sit idle when agents are available.

**How to apply:** When adding new task types, call POST /api/ats/task-types (admin). When a Pi completes work, it should POST /api/ats/result with the taskId. Compliance receipt is at GET /api/ats/receipt/:taskId (completed tasks only).
