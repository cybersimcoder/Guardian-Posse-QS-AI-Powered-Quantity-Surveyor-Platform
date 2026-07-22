---
name: FAM-AW RTOS-Agnostic AI Governance Wrapper
description: GP-#645–#648 wrapper that intercepts every RTOS API call with AWRT-CR receipts; backend is swappable at compile/runtime; static-alloc pools required for FreeRTOS POSIX builds.
---

## Inventions
- GP-#645 · PCM-DXXXII · AWRT-CR — runtime receipt: intercepts every task/queue/sem RTOS call
- GP-#646 · PCM-DXXXIII · AWCA-CR — cert assurance audit bundle: DO-178C/IEC-61508 JSON evidence export
- GP-#647 · PCM-DXXXIV · AWAG-CR — AI governor policy gate: pre-dispatch pluggable policy enforcement
- GP-#648 · PCM-DXXXV · AWSD-CR — sovereignty declaration: audit continuity when kernel is swapped

## Web page
`/rtos-agnostic-wrapper` in artifacts/atombeam-grid. Nav entry in Header.tsx ① Platform section, right after GP-RTOS Core.

## C harness
- `native/gp-rtos-harness/include/gp_rtos_wrap.h` — public API + `gp_rtos_backend_t` struct
- `native/gp-rtos-harness/src/gp_rtos_wrap.c` — FreeRTOS (default) + stub backends
- `make wrap-check` — stub compile (no FreeRTOS headers needed)

## Critical static-alloc constraint
FreeRTOS POSIX sim in this repo has `configSUPPORT_DYNAMIC_ALLOCATION=0`. The wrapper FreeRTOS backend uses small static pools for all three object types:
- Tasks: `GP_WRAP_MAX_TASKS=4`, `GP_WRAP_TASK_STK_DEPTH=512` words — `xTaskCreateStatic()`
- Queues: `GP_WRAP_MAX_QUEUES=4`, max 16 items × 64 bytes/item — `xQueueCreateStatic()`
- Semaphores: `GP_WRAP_MAX_SEMS=8` — `xSemaphoreCreateBinaryStatic()`

**Why:** `xTaskCreate`, `xQueueCreate`, `xSemaphoreCreateBinary` are heap-based — they either resolve to NULL or produce implicit-declaration errors when dynamic allocation is disabled. ANY future FreeRTOS backend code in this repo must use `*Static` variants.

**How to apply:** Before adding any FreeRTOS object creation call to harness code, check if it needs a `StaticXxx_t` buffer. When in doubt, search for `configSUPPORT_STATIC_ALLOCATION` in the FreeRTOSConfig.h.

## Next free
GP-#649 · PCM-DXXXVI
