/*
 * gp_rtos_wrap.h — RTOS-Agnostic AI Governance Wrapper
 * FAM-AW: GP-#645–#648 (AWRT-CR / AWCA-CR / AWAG-CR / AWSD-CR)
 *
 * A thin API shim that sits between application code and ANY RTOS kernel.
 * Every task, queue, semaphore, and timer call is intercepted, wrapped in
 * a CRTA governance receipt (AWRT-CR), and then forwarded to the underlying
 * RTOS via the backend interface below.
 *
 * Architecture:
 *   Application code  →  gp_rtos_wrap API  →  CRTA receipt  →  RTOS backend
 *
 * The wrapper is what gets certified, not the kernel. Swap FreeRTOS for
 * AIGoverner^RTOS, SafeRTOS, or bare-metal HAL — the governance chain and
 * its certification evidence are completely portable.
 *
 * Backend selection (compile-time flag):
 *   -DGP_RTOS_BACKEND_FREERTOS   (default — FreeRTOS 10.x / 11.x)
 *   -DGP_RTOS_BACKEND_STUB       (unit-test / bare-metal stub)
 *   (future: -DGP_RTOS_BACKEND_SAFERTOS, -DGP_RTOS_BACKEND_ZEPHYR)
 *
 * Guardian Posse IP — FAM-AW · Zero third-party codec dependency.
 */
#ifndef GP_RTOS_WRAP_H
#define GP_RTOS_WRAP_H

#include <stdint.h>
#include <stddef.h>
#include "gp_crta.h"

/* ── Opaque handle types ─────────────────────────────────────────────────────*/
typedef void *gp_task_handle_t;
typedef void *gp_queue_handle_t;
typedef void *gp_sem_handle_t;
typedef void *gp_timer_handle_t;

/* ── Task function signature ─────────────────────────────────────────────────*/
typedef void (*gp_task_fn_t)(void *param);

/* ── Wrapper return codes ────────────────────────────────────────────────────*/
typedef enum {
    GP_OK          = 0,
    GP_ERR_TIMEOUT = 1,
    GP_ERR_FULL    = 2,
    GP_ERR_FAIL    = 3,
} gp_status_t;

/* ── Policy gate callback — AWAG-CR (GP-#647) ───────────────────────────────
 * Called with each AWRT-CR receipt before the underlying RTOS call is made.
 * Return GP_OK to allow, GP_ERR_FAIL to block (policy violation).
 * NULL = no gate (allow all). */
typedef gp_status_t (*gp_policy_gate_t)(const gp_receipt_t *receipt, void *ctx);

/* ── Initialise wrapper ──────────────────────────────────────────────────────
 * Call once before any other gp_rtos_wrap function.
 * deployment_id: null-terminated string, embeds in sovereignty receipts.
 * gate:          optional AWAG-CR policy gate callback.
 * gate_ctx:      opaque context passed to gate on every call. */
void gp_wrap_init(const char *deployment_id, gp_policy_gate_t gate, void *gate_ctx);

/* ── Task lifecycle ──────────────────────────────────────────────────────────
 * Each call produces an AWRT-CR receipt and forwards to the RTOS backend. */
gp_status_t gp_wrap_task_create(
    gp_task_handle_t *handle,
    gp_task_fn_t      fn,
    const char       *name,
    uint32_t          stack_words,
    void             *param,
    uint32_t          priority);

gp_status_t gp_wrap_task_suspend(gp_task_handle_t handle, const char *name);
gp_status_t gp_wrap_task_resume (gp_task_handle_t handle, const char *name);
gp_status_t gp_wrap_task_delete (gp_task_handle_t handle, const char *name);

/* Current task yield — receipted preemption point */
void gp_wrap_task_yield(void);

/* ── Queue ───────────────────────────────────────────────────────────────────*/
gp_queue_handle_t gp_wrap_queue_create(const char *name, uint32_t len, uint32_t item_size);
gp_status_t       gp_wrap_queue_send  (gp_queue_handle_t q, const char *name, const void *item, uint32_t timeout_ms);
gp_status_t       gp_wrap_queue_recv  (gp_queue_handle_t q, const char *name, void *item,       uint32_t timeout_ms);
void              gp_wrap_queue_delete (gp_queue_handle_t q, const char *name);

/* ── Semaphore ───────────────────────────────────────────────────────────────*/
gp_sem_handle_t gp_wrap_sem_create (const char *name);
gp_status_t     gp_wrap_sem_take   (gp_sem_handle_t s, const char *name, uint32_t timeout_ms);
gp_status_t     gp_wrap_sem_give   (gp_sem_handle_t s, const char *name);
void            gp_wrap_sem_delete (gp_sem_handle_t s, const char *name);

/* ── Evidence / certification ────────────────────────────────────────────────
 * AWCA-CR (GP-#646): emit a JSON certification assurance audit bundle
 * to the provided FILE* (or stdout if NULL).
 * Packages the last N AWRT-CR receipts + epoch seal + sovereignty declaration
 * into a DO-178C / IEC 61508 evidence artifact. */
void gp_wrap_emit_cert_bundle(void *file_ptr, uint32_t max_receipts);

/* ── Sovereignty declaration ─────────────────────────────────────────────────
 * AWSD-CR (GP-#648): emit a portability receipt when the underlying RTOS
 * is swapped. Chains from the previous sovereignty tag so audit continuity
 * is preserved across kernel migrations. */
void gp_wrap_sovereignty_declare(const char *new_kernel_id, const char *prev_sovereign_tag);

/* ── Receipt access (read-only) ──────────────────────────────────────────────
 * Returns a pointer to the most recent AWRT-CR receipt emitted. */
const gp_receipt_t *gp_wrap_last_receipt(void);

/* ── Backend interface (implemented per-platform) ───────────────────────────
 * Each backend provides these 10 functions. The wrapper calls them after
 * CRTA receipt generation. Application code never calls these directly. */
typedef struct {
    const char *kernel_name;   /* e.g. "FreeRTOS-11.1.0" */

    int   (*task_create) (void **h, gp_task_fn_t fn, const char *name, uint32_t sw, void *p, uint32_t prio);
    int   (*task_suspend)(void *h);
    int   (*task_resume) (void *h);
    int   (*task_delete) (void *h);
    void  (*task_yield)  (void);

    void *(*queue_create)(uint32_t len, uint32_t item_size);
    int   (*queue_send)  (void *q, const void *item, uint32_t timeout_ms);
    int   (*queue_recv)  (void *q, void *item,       uint32_t timeout_ms);
    void  (*queue_delete)(void *q);

    void *(*sem_create)(void);
    int   (*sem_take)  (void *s, uint32_t timeout_ms);
    int   (*sem_give)  (void *s);
    void  (*sem_delete)(void *s);
} gp_rtos_backend_t;

/* Register a custom backend (for non-FreeRTOS targets) */
void gp_wrap_set_backend(const gp_rtos_backend_t *backend);

#endif /* GP_RTOS_WRAP_H */
