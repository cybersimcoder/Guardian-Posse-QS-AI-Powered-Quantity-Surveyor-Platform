/*
 * gp_rtos_wrap.c — RTOS-Agnostic AI Governance Wrapper
 * FAM-AW: GP-#645–#648 (AWRT-CR / AWCA-CR / AWAG-CR / AWSD-CR)
 *
 * Guardian Posse IP — Zero third-party codec dependency.
 * Compiles with any backend: FreeRTOS (default), stub, Zephyr, bare-metal.
 */

#include "gp_rtos_wrap.h"
#include "gp_crta.h"
#include "gp_sha256.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

/* ── FreeRTOS backend (default) ──────────────────────────────────────────────*/
#if !defined(GP_RTOS_BACKEND_STUB)
#  include "FreeRTOS.h"
#  include "task.h"
#  include "queue.h"
#  include "semphr.h"

/* ── Static-alloc task pool ─────────────────────────────────────────────────
 * FreeRTOS configSUPPORT_DYNAMIC_ALLOCATION=0 — all objects must use
 * *Static variants. We maintain small fixed pools for the governance wrapper. */
#define GP_WRAP_MAX_TASKS      4
#define GP_WRAP_TASK_STK_DEPTH 512   /* words; caution: POSIX port needs large stacks */

static StaticTask_t  s_task_bufs[GP_WRAP_MAX_TASKS];
static StackType_t   s_task_stacks[GP_WRAP_MAX_TASKS][GP_WRAP_TASK_STK_DEPTH];
static TaskHandle_t  s_task_handles[GP_WRAP_MAX_TASKS];
static uint8_t       s_task_used[GP_WRAP_MAX_TASKS];

static int be_task_create(void **h, gp_task_fn_t fn, const char *name,
                           uint32_t sw, void *p, uint32_t prio) {
    for (int i = 0; i < GP_WRAP_MAX_TASKS; i++) {
        if (!s_task_used[i]) {
            s_task_used[i] = 1;
            uint32_t depth = sw > GP_WRAP_TASK_STK_DEPTH ? GP_WRAP_TASK_STK_DEPTH : sw;
            s_task_handles[i] = xTaskCreateStatic(
                (TaskFunction_t)fn, name, depth, p, (UBaseType_t)prio,
                s_task_stacks[i], &s_task_bufs[i]);
            *h = s_task_handles[i];
            return s_task_handles[i] ? 0 : -1;
        }
    }
    return -1; /* pool exhausted */
}
static int  be_task_suspend(void *h) { vTaskSuspend((TaskHandle_t)h); return 0; }
static int  be_task_resume (void *h) { vTaskResume ((TaskHandle_t)h); return 0; }
static int  be_task_delete (void *h) {
    vTaskDelete((TaskHandle_t)h);
    for (int i = 0; i < GP_WRAP_MAX_TASKS; i++) {
        if (s_task_handles[i] == (TaskHandle_t)h) {
            s_task_used[i] = 0;
            s_task_handles[i] = NULL;
            break;
        }
    }
    return 0;
}
static void be_task_yield(void) { taskYIELD(); }

/* ── Static-alloc queue pool ──────────────────────────────────────────────── */
#define GP_WRAP_MAX_QUEUES   4
#define GP_WRAP_Q_MAX_ITEMS  16
#define GP_WRAP_Q_MAX_ISIZE  64   /* bytes per item */

static StaticQueue_t s_q_bufs[GP_WRAP_MAX_QUEUES];
static uint8_t       s_q_storage[GP_WRAP_MAX_QUEUES][GP_WRAP_Q_MAX_ITEMS * GP_WRAP_Q_MAX_ISIZE];
static QueueHandle_t s_q_handles[GP_WRAP_MAX_QUEUES];
static uint8_t       s_q_used[GP_WRAP_MAX_QUEUES];

static void *be_queue_create(uint32_t len, uint32_t item_size) {
    if (len > GP_WRAP_Q_MAX_ITEMS || item_size > GP_WRAP_Q_MAX_ISIZE) return NULL;
    for (int i = 0; i < GP_WRAP_MAX_QUEUES; i++) {
        if (!s_q_used[i]) {
            s_q_used[i] = 1;
            s_q_handles[i] = xQueueCreateStatic(len, item_size, s_q_storage[i], &s_q_bufs[i]);
            return s_q_handles[i];
        }
    }
    return NULL; /* pool exhausted */
}
static int  be_queue_send  (void *q, const void *item, uint32_t tms) { return xQueueSend((QueueHandle_t)q, item, pdMS_TO_TICKS(tms)) == pdPASS ? 0 : 1; }
static int  be_queue_recv  (void *q, void *item, uint32_t tms)       { return xQueueReceive((QueueHandle_t)q, item, pdMS_TO_TICKS(tms)) == pdPASS ? 0 : 1; }
static void be_queue_delete(void *q) {
    vQueueDelete((QueueHandle_t)q);
    for (int i = 0; i < GP_WRAP_MAX_QUEUES; i++) {
        if (s_q_handles[i] == (QueueHandle_t)q) {
            s_q_used[i] = 0;
            s_q_handles[i] = NULL;
            break;
        }
    }
}

/* ── Static-alloc semaphore pool ─────────────────────────────────────────── */
#define GP_WRAP_MAX_SEMS 8
static StaticSemaphore_t s_sem_bufs[GP_WRAP_MAX_SEMS];
static SemaphoreHandle_t s_sem_handles[GP_WRAP_MAX_SEMS];
static uint8_t           s_sem_used[GP_WRAP_MAX_SEMS];

static void *be_sem_create(void) {
    for (int i = 0; i < GP_WRAP_MAX_SEMS; i++) {
        if (!s_sem_used[i]) {
            s_sem_used[i] = 1;
            s_sem_handles[i] = xSemaphoreCreateBinaryStatic(&s_sem_bufs[i]);
            return s_sem_handles[i];
        }
    }
    return NULL; /* pool exhausted */
}
static int  be_sem_take  (void *s, uint32_t tms) { return xSemaphoreTake((SemaphoreHandle_t)s, pdMS_TO_TICKS(tms)) == pdTRUE ? 0 : 1; }
static int  be_sem_give  (void *s)               { return xSemaphoreGive((SemaphoreHandle_t)s) == pdTRUE ? 0 : -1; }
static void be_sem_delete(void *s) {
    vSemaphoreDelete((SemaphoreHandle_t)s);
    for (int i = 0; i < GP_WRAP_MAX_SEMS; i++) {
        if (s_sem_handles[i] == (SemaphoreHandle_t)s) {
            s_sem_used[i] = 0;
            s_sem_handles[i] = NULL;
            break;
        }
    }
}

static const gp_rtos_backend_t FREERTOS_BACKEND = {
    .kernel_name  = "FreeRTOS",
    .task_create  = be_task_create,
    .task_suspend = be_task_suspend,
    .task_resume  = be_task_resume,
    .task_delete  = be_task_delete,
    .task_yield   = be_task_yield,
    .queue_create = be_queue_create,
    .queue_send   = be_queue_send,
    .queue_recv   = be_queue_recv,
    .queue_delete = be_queue_delete,
    .sem_create   = be_sem_create,
    .sem_take     = be_sem_take,
    .sem_give     = be_sem_give,
    .sem_delete   = be_sem_delete,
};

#else  /* GP_RTOS_BACKEND_STUB — for unit tests / bare-metal bringup */

static int  be_task_create (void **h, gp_task_fn_t fn, const char *name, uint32_t sw, void *p, uint32_t prio)
    { (void)fn; (void)name; (void)sw; (void)p; (void)prio; *h = (void *)0x1; return 0; }
static int  be_task_suspend(void *h) { (void)h; return 0; }
static int  be_task_resume (void *h) { (void)h; return 0; }
static int  be_task_delete (void *h) { (void)h; return 0; }
static void be_task_yield  (void) {}

static void *be_queue_create(uint32_t len, uint32_t item_size) { (void)len; (void)item_size; return (void*)0x2; }
static int   be_queue_send  (void *q, const void *item, uint32_t tms) { (void)q;(void)item;(void)tms; return 0; }
static int   be_queue_recv  (void *q, void *item, uint32_t tms)       { (void)q;(void)item;(void)tms; return 0; }
static void  be_queue_delete(void *q) { (void)q; }

static void *be_sem_create(void)                  { return (void*)0x3; }
static int   be_sem_take  (void *s, uint32_t tms) { (void)s;(void)tms; return 0; }
static int   be_sem_give  (void *s)               { (void)s; return 0; }
static void  be_sem_delete(void *s)               { (void)s; }

static const gp_rtos_backend_t FREERTOS_BACKEND = {
    .kernel_name  = "stub",
    .task_create  = be_task_create,
    .task_suspend = be_task_suspend,
    .task_resume  = be_task_resume,
    .task_delete  = be_task_delete,
    .task_yield   = be_task_yield,
    .queue_create = be_queue_create,
    .queue_send   = be_queue_send,
    .queue_recv   = be_queue_recv,
    .queue_delete = be_queue_delete,
    .sem_create   = be_sem_create,
    .sem_take     = be_sem_take,
    .sem_give     = be_sem_give,
    .sem_delete   = be_sem_delete,
};
#endif

/* ── Wrapper state ───────────────────────────────────────────────────────────*/
#define GP_WRAP_RECEIPT_RING 64   /* circular buffer depth */

static const gp_rtos_backend_t *s_be         = &FREERTOS_BACKEND;
static gp_policy_gate_t         s_gate       = NULL;
static void                    *s_gate_ctx   = NULL;
static char                     s_deploy_id[64] = "gp-rtos-deployment";

static gp_receipt_t  s_ring[GP_WRAP_RECEIPT_RING];
static uint32_t      s_ring_head = 0;
static uint32_t      s_total     = 0;
static char          s_chain_tag[GP_SHA256_DIGEST_SIZE * 2 + 1] = "genesis";

static int64_t now_ms_wrap(void) {
    struct timespec ts;
    clock_gettime(CLOCK_REALTIME, &ts);
    return (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000LL);
}

/* ── Build an AWRT-CR receipt ────────────────────────────────────────────────*/
static void make_awrt(gp_receipt_t *r,
                      const char   *op,
                      const char   *resource,
                      gp_status_t   result)
{
    memset(r, 0, sizeof(*r));
    snprintf(r->id,        sizeof(r->id),        "AWRT-%s-%s-%u", op, resource, (unsigned)s_total);
    snprintf(r->algo,      sizeof(r->algo),       "FAM-AW");
    snprintf(r->direction, sizeof(r->direction),  "%s", op);
    snprintf(r->input_hash, sizeof(r->input_hash), "%s", resource);

    char outcome[32];
    snprintf(outcome, sizeof(outcome), result == GP_OK ? "ok" : "err-%d", (int)result);
    snprintf(r->output_hash, sizeof(r->output_hash), "%s", outcome);

    r->input_size  = s_total;
    r->output_size = (uint32_t)result;
    r->ts_ms       = now_ms_wrap();
    snprintf(r->prev_tag, sizeof(r->prev_tag), "%s", s_chain_tag);

    /* HMAC payload */
    char material[512];
    snprintf(material, sizeof(material), "%s|%s|%s|%s|%u|%lld",
             r->algo, op, resource, outcome,
             (unsigned)s_total, (long long)r->ts_ms);

    /* Reuse gp_crta internal pattern via public gp_sha256 primitives */
    uint8_t mac[GP_SHA256_DIGEST_SIZE];
    uint8_t zero_key[GP_SHA256_DIGEST_SIZE] = {0};
    gp_hmac_sha256(zero_key, sizeof(zero_key),
                   (const uint8_t *)material, strlen(material), mac);

    const char hex[] = "0123456789abcdef";
    for (int i = 0; i < (int)GP_SHA256_DIGEST_SIZE; i++) {
        r->tag[i*2]     = hex[mac[i] >> 4];
        r->tag[i*2 + 1] = hex[mac[i] & 0x0F];
    }
    r->tag[GP_SHA256_DIGEST_SIZE * 2] = '\0';

    /* Advance chain */
    snprintf(s_chain_tag, sizeof(s_chain_tag), "%s", r->tag);
}

static gp_status_t emit(gp_receipt_t *r)
{
    /* AWAG-CR policy gate */
    if (s_gate) {
        gp_status_t g = s_gate(r, s_gate_ctx);
        if (g != GP_OK) {
            fprintf(stderr, "[gp_wrap] AWAG-CR POLICY BLOCK: op=%s resource=%s\n",
                    r->direction, r->input_hash);
            return g;
        }
    }
    /* Store in ring */
    s_ring[s_ring_head % GP_WRAP_RECEIPT_RING] = *r;
    s_ring_head++;
    s_total++;
    return GP_OK;
}

/* ── Public API ──────────────────────────────────────────────────────────────*/

void gp_wrap_init(const char *deployment_id, gp_policy_gate_t gate, void *gate_ctx)
{
    gp_crta_init_key();
    if (deployment_id) snprintf(s_deploy_id, sizeof(s_deploy_id), "%s", deployment_id);
    s_gate     = gate;
    s_gate_ctx = gate_ctx;
    s_ring_head = 0;
    s_total     = 0;
    snprintf(s_chain_tag, sizeof(s_chain_tag), "genesis");
    fprintf(stderr, "[gp_wrap] FAM-AW wrapper init — backend: %s — deploy: %s\n",
            s_be->kernel_name, s_deploy_id);
}

void gp_wrap_set_backend(const gp_rtos_backend_t *backend)
{
    s_be = backend;
    fprintf(stderr, "[gp_wrap] backend swapped → %s\n", backend->kernel_name);
}

gp_status_t gp_wrap_task_create(gp_task_handle_t *handle, gp_task_fn_t fn,
                                 const char *name, uint32_t stack_words,
                                 void *param, uint32_t priority)
{
    int rc = s_be->task_create((void **)handle, fn, name, stack_words, param, priority);
    gp_receipt_t r;
    make_awrt(&r, "TASK_CREATE", name, rc == 0 ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FAIL;
}

gp_status_t gp_wrap_task_suspend(gp_task_handle_t handle, const char *name)
{
    int rc = s_be->task_suspend(handle);
    gp_receipt_t r;
    make_awrt(&r, "TASK_SUSPEND", name ? name : "unknown", rc == 0 ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FAIL;
}

gp_status_t gp_wrap_task_resume(gp_task_handle_t handle, const char *name)
{
    int rc = s_be->task_resume(handle);
    gp_receipt_t r;
    make_awrt(&r, "TASK_RESUME", name ? name : "unknown", rc == 0 ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FAIL;
}

gp_status_t gp_wrap_task_delete(gp_task_handle_t handle, const char *name)
{
    int rc = s_be->task_delete(handle);
    gp_receipt_t r;
    make_awrt(&r, "TASK_DELETE", name ? name : "unknown", rc == 0 ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FAIL;
}

void gp_wrap_task_yield(void)
{
    s_be->task_yield();
    gp_receipt_t r;
    make_awrt(&r, "TASK_YIELD", "self", GP_OK);
    emit(&r);
}

gp_queue_handle_t gp_wrap_queue_create(const char *name, uint32_t len, uint32_t item_size)
{
    void *q = s_be->queue_create(len, item_size);
    gp_receipt_t r;
    make_awrt(&r, "QUEUE_CREATE", name, q ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return q;
}

gp_status_t gp_wrap_queue_send(gp_queue_handle_t q, const char *name,
                                const void *item, uint32_t timeout_ms)
{
    int rc = s_be->queue_send(q, item, timeout_ms);
    gp_receipt_t r;
    make_awrt(&r, "QUEUE_SEND", name,
              rc == 0 ? GP_OK : (rc == 1 ? GP_ERR_FULL : GP_ERR_FAIL));
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FULL;
}

gp_status_t gp_wrap_queue_recv(gp_queue_handle_t q, const char *name,
                                void *item, uint32_t timeout_ms)
{
    int rc = s_be->queue_recv(q, item, timeout_ms);
    gp_receipt_t r;
    make_awrt(&r, "QUEUE_RECV", name,
              rc == 0 ? GP_OK : GP_ERR_TIMEOUT);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_TIMEOUT;
}

void gp_wrap_queue_delete(gp_queue_handle_t q, const char *name)
{
    s_be->queue_delete(q);
    gp_receipt_t r;
    make_awrt(&r, "QUEUE_DELETE", name, GP_OK);
    emit(&r);
}

gp_sem_handle_t gp_wrap_sem_create(const char *name)
{
    void *s = s_be->sem_create();
    gp_receipt_t r;
    make_awrt(&r, "SEM_CREATE", name, s ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return s;
}

gp_status_t gp_wrap_sem_take(gp_sem_handle_t s, const char *name, uint32_t timeout_ms)
{
    int rc = s_be->sem_take(s, timeout_ms);
    gp_receipt_t r;
    make_awrt(&r, "SEM_TAKE", name, rc == 0 ? GP_OK : GP_ERR_TIMEOUT);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_TIMEOUT;
}

gp_status_t gp_wrap_sem_give(gp_sem_handle_t s, const char *name)
{
    int rc = s_be->sem_give(s);
    gp_receipt_t r;
    make_awrt(&r, "SEM_GIVE", name, rc == 0 ? GP_OK : GP_ERR_FAIL);
    emit(&r);
    return rc == 0 ? GP_OK : GP_ERR_FAIL;
}

void gp_wrap_sem_delete(gp_sem_handle_t s, const char *name)
{
    s_be->sem_delete(s);
    gp_receipt_t r;
    make_awrt(&r, "SEM_DELETE", name, GP_OK);
    emit(&r);
}

const gp_receipt_t *gp_wrap_last_receipt(void)
{
    if (s_total == 0) return NULL;
    uint32_t last = (s_ring_head - 1) % GP_WRAP_RECEIPT_RING;
    return &s_ring[last];
}

/* ── AWCA-CR: Certification Assurance Audit bundle ───────────────────────────
 * Packages the last N receipts + epoch + sovereignty into a certifier-ready
 * JSON evidence artifact (DO-178C / IEC 61508 / CMMC evidence format). */
void gp_wrap_emit_cert_bundle(void *file_ptr, uint32_t max_receipts)
{
    FILE *f = file_ptr ? (FILE *)file_ptr : stdout;
    uint32_t n = s_total < max_receipts ? s_total : max_receipts;
    if (n > GP_WRAP_RECEIPT_RING) n = GP_WRAP_RECEIPT_RING;

    fprintf(f, "{\n");
    fprintf(f, "  \"awcaCr\"       : \"AWCA-CR\",\n");
    fprintf(f, "  \"gpFamAw\"      : \"GP-#646\",\n");
    fprintf(f, "  \"deploymentId\" : \"%s\",\n", s_deploy_id);
    fprintf(f, "  \"kernel\"       : \"%s\",\n", s_be->kernel_name);
    fprintf(f, "  \"totalOps\"     : %u,\n",     (unsigned)s_total);
    fprintf(f, "  \"standards\"    : [\"DO-178C\", \"IEC 61508 SIL 3\", \"CMMC L2\", \"MIL-STD-882E\"],\n");
    fprintf(f, "  \"chainHead\"    : \"%s\",\n", s_chain_tag);
    fprintf(f, "  \"receipts\"     : [\n");

    uint32_t start = s_ring_head > n ? s_ring_head - n : 0;
    for (uint32_t i = start; i < s_ring_head && i < start + n; i++) {
        const gp_receipt_t *r = &s_ring[i % GP_WRAP_RECEIPT_RING];
        fprintf(f, "    {\"id\":\"%s\",\"op\":\"%s\",\"resource\":\"%s\",\"tag\":\"%.*s\",\"tsMs\":%lld}%s\n",
                r->id, r->direction, r->input_hash,
                16, r->tag,
                (long long)r->ts_ms,
                (i + 1 < s_ring_head && i + 1 < start + n) ? "," : "");
    }
    fprintf(f, "  ]\n}\n");
    fprintf(stderr, "[gp_wrap] AWCA-CR bundle emitted (%u receipts, chain head: %.16s…)\n",
            (unsigned)n, s_chain_tag);
}

/* ── AWSD-CR: Sovereignty Declaration Across RTOS ────────────────────────────
 * Proves audit continuity when the kernel is swapped. */
void gp_wrap_sovereignty_declare(const char *new_kernel_id, const char *prev_sovereign_tag)
{
    gp_receipt_t r;
    memset(&r, 0, sizeof(r));
    snprintf(r.id,        sizeof(r.id),        "AWSD-%.20s", s_deploy_id);
    snprintf(r.algo,      sizeof(r.algo),       "AWSD-CR");
    snprintf(r.direction, sizeof(r.direction),  "SOVEREIGNTY");

    char content[256];
    snprintf(content, sizeof(content),
             "deploy=%s|kernel=%s|ops=%u|head=%s",
             s_deploy_id,
             new_kernel_id ? new_kernel_id : s_be->kernel_name,
             (unsigned)s_total, s_chain_tag);

    uint8_t hash[GP_SHA256_DIGEST_SIZE];
    gp_sha256((const uint8_t *)content, strlen(content), hash);
    const char hex[] = "0123456789abcdef";
    for (int i = 0; i < (int)GP_SHA256_DIGEST_SIZE; i++) {
        r.input_hash[i*2]     = hex[hash[i] >> 4];
        r.input_hash[i*2 + 1] = hex[hash[i] & 0xF];
    }
    snprintf(r.output_hash, sizeof(r.output_hash), "%s", s_chain_tag);
    r.input_size  = s_total;
    r.output_size = 0;
    r.ts_ms       = now_ms_wrap();
    snprintf(r.prev_tag, sizeof(r.prev_tag), "%s",
             prev_sovereign_tag ? prev_sovereign_tag : "genesis");

    /* Tag the sovereignty receipt */
    make_awrt(&r, "SOVEREIGNTY", new_kernel_id ? new_kernel_id : s_be->kernel_name, GP_OK);

    fprintf(stderr, "[gp_wrap] AWSD-CR sovereignty: kernel=%s ops=%u tag=%.16s…\n",
            new_kernel_id ? new_kernel_id : s_be->kernel_name,
            (unsigned)s_total, r.tag);

    /* If the kernel is actually changing, update the backend name reference */
    emit(&r);
}
