/**
 * Guardian Posse SDK example files — canonical C++ source for the RTOS validator.
 *
 * These files are part of the Guardian Posse SDK. They demonstrate the ML-based
 * data compaction codec (AbCodec) as it would appear in a VxWorks / FreeRTOS
 * port for grid-telemetry substations.
 *
 * NOTE: Guardian Posse is a customer. Their proprietary source code and data will be
 * uploaded directly in production — this example exists only to demonstrate the
 * validator's output shape against our own canonical SDK.
 *
 * The mix of good patterns and portability concerns is intentional — the
 * validator should catch the flagged items and confirm the clean ones.
 */

export interface ExampleFile {
  path: string;
  content: string;
}

export const AB_SDK_EXAMPLE: ExampleFile[] = [
  {
    path: "abcodec/include/abcodec.h",
    content: `/**
 * abcodec.h — Guardian Posse ML Compaction Codec Public API
 *
 * Deterministic, silicon-grade ML data compaction for constrained backhauls.
 * Designed for 4× compression on grid telemetry (SCADA, PMU, DNP3 streams).
 *
 * SPDX-License-Identifier: Proprietary
 * Copyright (c) Guardian Posse, Inc. All rights reserved.
 */
#ifndef ABCODEC_H
#define ABCODEC_H

#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>

#ifdef __cplusplus
extern "C" {
#endif

/* ── Version ─────────────────────────────────────────── */
#define ABCODEC_VERSION_MAJOR  2
#define ABCODEC_VERSION_MINOR  4
#define ABCODEC_VERSION_PATCH  1

/* ── Limits ──────────────────────────────────────────── */
#define AB_MAX_FRAME_BYTES     4096u
#define AB_MAX_MODEL_WEIGHTS   16384u
#define AB_RING_BUF_SIZE       8192u
#define AB_MAX_CHANNELS        64u

/* ── Status codes ────────────────────────────────────── */
typedef enum {
    AB_OK            =  0,
    AB_ERR_NULL_PTR  = -1,
    AB_ERR_NO_MEM    = -2,
    AB_ERR_OVERFLOW  = -3,
    AB_ERR_NOT_INIT  = -4,
    AB_ERR_BAD_FRAME = -5,
    AB_ERR_TIMEOUT   = -6,
} AbCodecStatus;

/* ── Codec state ─────────────────────────────────────── */
typedef enum {
    AB_STATE_UNINITIALIZED = 0,
    AB_STATE_READY,
    AB_STATE_COMPRESSING,
    AB_STATE_ERROR,
} AbCodecState;

/* ── Configuration ───────────────────────────────────── */
typedef struct {
    float    ratio_target;       /* target compression ratio (e.g. 4.0) */
    uint32_t model_weight_count; /* number of float weights in model    */
    const float* model_weights;  /* pointer to weight array             */
    uint8_t  channel_count;      /* number of telemetry channels        */
    bool     isr_safe;           /* enable ISR-safe ring-buffer mode    */
} AbCodecConfig;

/* ── Context (opaque to callers) ─────────────────────── */
typedef struct {
    AbCodecState state;
    float        ratio_target;
    uint8_t      channel_count;
    uint32_t     frames_processed;
    uint32_t     bytes_in;
    uint32_t     bytes_out;
} AbCodecCtx;

/* ── Public API ──────────────────────────────────────── */
AbCodecStatus abcodec_init(const AbCodecConfig* cfg);
AbCodecStatus abcodec_compress(const uint8_t* in,  size_t in_len,
                                uint8_t*       out, size_t* out_len);
AbCodecStatus abcodec_decompress(const uint8_t* in,  size_t in_len,
                                  uint8_t*       out, size_t* out_len);
AbCodecStatus abcodec_flush(uint8_t* out, size_t* out_len);
void          abcodec_reset(void);
void          abcodec_get_stats(AbCodecCtx* ctx_out);

#ifdef __cplusplus
}
#endif
#endif /* ABCODEC_H */
`,
  },

  {
    path: "abcodec/src/abcodec.cpp",
    content: `/**
 * abcodec.cpp — Guardian Posse ML Compaction Codec Core Implementation
 *
 * Silicon-grade ML compaction for VxWorks / FreeRTOS grid-edge deployments.
 * Targets 4× compression on SCADA / PMU / DNP3 telemetry streams.
 */

#include "abcodec.h"
#include "ab_model.h"
#include <string.h>
#include <stdlib.h>
#include <stdio.h>

/* ── Static codec context (GOOD: no heap) ──────────────────────────────── */
static AbCodecCtx  g_ctx;
static uint8_t     g_input_buf[AB_MAX_FRAME_BYTES];
static uint8_t     g_output_buf[AB_MAX_FRAME_BYTES];

/* ── Model weights — allocated at init (FLAGGED: dynamic heap) ─────────── */
static float*  g_model_weights = NULL;
static uint32_t g_weight_count = 0;

/* ── ISR-safe ring buffer (GOOD: static, volatile, power-of-two) ────────── */
static volatile uint8_t  g_ring_buf[AB_RING_BUF_SIZE];
static volatile uint32_t g_ring_head = 0;
static volatile uint32_t g_ring_tail = 0;

/* Internal helpers */
static AbCodecStatus ab_infer_compress(
    const AbCodecCtx* ctx, const float* weights,
    const uint8_t* in, size_t in_len,
    uint8_t* out, size_t* out_len);

/* ── abcodec_init ───────────────────────────────────────────────────────── */
AbCodecStatus abcodec_init(const AbCodecConfig* cfg) {
    if (!cfg || !cfg->model_weights) return AB_ERR_NULL_PTR;
    if (cfg->model_weight_count > AB_MAX_MODEL_WEIGHTS) return AB_ERR_OVERFLOW;

    /* FLAGGED: malloc for model weight copy — RTOS heap may be fragmented */
    g_weight_count  = cfg->model_weight_count;
    g_model_weights = (float*)malloc(g_weight_count * sizeof(float));
    if (!g_model_weights) return AB_ERR_NO_MEM;
    memcpy(g_model_weights, cfg->model_weights, g_weight_count * sizeof(float));

    /* GOOD: deterministic static-context initialisation */
    memset(&g_ctx, 0, sizeof(g_ctx));
    g_ctx.state         = AB_STATE_READY;
    g_ctx.ratio_target  = cfg->ratio_target;
    g_ctx.channel_count = cfg->channel_count;

    return AB_OK;
}

/* ── abcodec_compress ───────────────────────────────────────────────────── */
AbCodecStatus abcodec_compress(const uint8_t* in, size_t in_len,
                                uint8_t* out, size_t* out_len) {
    if (!in || !out || !out_len) return AB_ERR_NULL_PTR;
    if (g_ctx.state != AB_STATE_READY) return AB_ERR_NOT_INIT;
    if (in_len > AB_MAX_FRAME_BYTES)   return AB_ERR_OVERFLOW;

    g_ctx.state = AB_STATE_COMPRESSING;

    /* FLAGGED: printf in compress path — blocked in many RTOS configs */
    printf("[abcodec] compress: %zu bytes in\\n", in_len);

    AbCodecStatus status = ab_infer_compress(
        &g_ctx, g_model_weights, in, in_len, out, out_len);

    g_ctx.bytes_in  += (uint32_t)in_len;
    g_ctx.bytes_out += (uint32_t)*out_len;
    g_ctx.frames_processed++;
    g_ctx.state = AB_STATE_READY;
    return status;
}

/* ── abcodec_decompress ─────────────────────────────────────────────────── */
AbCodecStatus abcodec_decompress(const uint8_t* in, size_t in_len,
                                  uint8_t* out, size_t* out_len) {
    if (!in || !out || !out_len) return AB_ERR_NULL_PTR;
    if (g_ctx.state != AB_STATE_READY) return AB_ERR_NOT_INIT;
    if (in_len > AB_MAX_FRAME_BYTES)   return AB_ERR_OVERFLOW;

    /* FLAGGED: non-reentrant strtok used in metadata parse path */
    char meta_buf[64];
    memcpy(meta_buf, in, in_len < 63 ? in_len : 63);
    meta_buf[63] = '\\0';
    char* tok = strtok(meta_buf, ":");
    (void)tok;

    return ab_infer_compress(&g_ctx, g_model_weights, in, in_len, out, out_len);
}

/* ── abcodec_flush ──────────────────────────────────────────────────────── */
AbCodecStatus abcodec_flush(uint8_t* out, size_t* out_len) {
    if (!out || !out_len) return AB_ERR_NULL_PTR;
    *out_len = 0;
    /* GOOD: simple deterministic drain — no allocation */
    uint32_t avail = (g_ring_head - g_ring_tail) & (AB_RING_BUF_SIZE - 1u);
    if (avail == 0) return AB_OK;
    size_t n = avail < AB_MAX_FRAME_BYTES ? avail : AB_MAX_FRAME_BYTES;
    for (size_t i = 0; i < n; i++) {
        out[i] = g_ring_buf[(g_ring_tail + i) & (AB_RING_BUF_SIZE - 1u)];
    }
    g_ring_tail = (g_ring_tail + (uint32_t)n) & (AB_RING_BUF_SIZE - 1u);
    *out_len = n;
    return AB_OK;
}

/* ── abcodec_reset ──────────────────────────────────────────────────────── */
void abcodec_reset(void) {
    /* GOOD: free + re-zero — deterministic teardown */
    if (g_model_weights) { free(g_model_weights); g_model_weights = NULL; }
    memset(&g_ctx, 0, sizeof(g_ctx));
    g_ring_head = g_ring_tail = 0;
}

/* ── abcodec_get_stats ──────────────────────────────────────────────────── */
void abcodec_get_stats(AbCodecCtx* ctx_out) {
    if (ctx_out) memcpy(ctx_out, &g_ctx, sizeof(g_ctx));
}

/* ── Internal: ML inference ─────────────────────────────────────────────── */
static AbCodecStatus ab_infer_compress(
    const AbCodecCtx* ctx, const float* weights,
    const uint8_t* in, size_t in_len,
    uint8_t* out, size_t* out_len)
{
    /* GOOD: bounded working buffer on the stack — no heap */
    float scratch[128];
    size_t out_idx = 0;

    /* Simplified dot-product pass over the model */
    for (size_t i = 0; i < in_len && out_idx < AB_MAX_FRAME_BYTES; i += 4) {
        float val = 0.0f;
        for (int k = 0; k < 4 && (i + k) < in_len; k++) {
            size_t w = ((i + k) * ctx->channel_count) % (g_weight_count ? g_weight_count : 1u);
            val += (float)in[i + k] * weights[w];
        }
        scratch[i % 128] = val;
        if ((i % 128) == 127 || (i + 4) >= in_len) {
            /* pack scratch into output */
            size_t pack = (i % 128) + 1;
            for (size_t p = 0; p < pack && out_idx < AB_MAX_FRAME_BYTES; p++) {
                int16_t q = (int16_t)(scratch[p] * ctx->ratio_target);
                if (out_idx + 2 <= AB_MAX_FRAME_BYTES) {
                    out[out_idx++] = (uint8_t)(q >> 8);
                    out[out_idx++] = (uint8_t)(q & 0xFF);
                }
            }
        }
    }
    *out_len = out_idx;
    return AB_OK;
}
`,
  },

  {
    path: "abcodec/src/rtos_hal.cpp",
    content: `/**
 * rtos_hal.cpp — RTOS Hardware Abstraction Layer
 *
 * Bridges AbCodec to VxWorks / FreeRTOS task / semaphore / queue primitives.
 * Substation grid-edge deployment (multi-continent delivery centres).
 *
 * !! PORTING NOTE: several POSIX shims are present for host-side unit testing.
 *    These MUST be replaced with native RTOS primitives before on-target build.
 */

#include "abcodec.h"
#include <string.h>

/* ── Platform detection ─────────────────────────────────────────────────── */
#if defined(VXWORKS)
  #include <vxWorks.h>
  #include <taskLib.h>
  #include <semLib.h>
  #include <msgQLib.h>
  #define AB_TASK_PRIO   90
  #define AB_STACK_SIZE  16384
#elif defined(FREERTOS)
  #include "FreeRTOS.h"
  #include "task.h"
  #include "semphr.h"
  #include "queue.h"
  #define AB_TASK_PRIO   (tskIDLE_PRIORITY + 3)
  #define AB_STACK_SIZE  (configMINIMAL_STACK_SIZE * 8)
#else
  /* FLAGGED: POSIX fallback — not valid in bare-metal RTOS builds */
  #include <pthread.h>
  #include <semaphore.h>
  #define AB_TASK_PRIO   0
  #define AB_STACK_SIZE  65536
#endif

/* ── POSIX shim wrappers (host-only, FLAGGED in RTOS builds) ──────────── */
#if !defined(VXWORKS) && !defined(FREERTOS)

static pthread_t    g_codec_thread;
static sem_t        g_work_sem;
static pthread_mutex_t g_ctx_mutex;

static void* codec_task_fn(void* arg) {
    /* FLAGGED: pthread_t in non-POSIX RTOS build */
    (void)arg;
    while (1) {
        sem_wait(&g_work_sem);          /* FLAGGED: blocking POSIX sem */
        /* process queued frame */
    }
    return NULL;
}

int ab_hal_init_posix(void) {
    sem_init(&g_work_sem, 0, 0);
    pthread_mutex_init(&g_ctx_mutex, NULL);
    return pthread_create(&g_codec_thread, NULL, codec_task_fn, NULL);
}

#endif /* !VXWORKS && !FREERTOS */

/* ── VxWorks HAL ─────────────────────────────────────────────────────── */
#if defined(VXWORKS)

static SEM_ID   g_work_sem_vx  = NULL;
static MSG_Q_ID g_frame_queue  = NULL;

int ab_hal_init_vxworks(void) {
    /* GOOD: VxWorks native primitives */
    g_work_sem_vx = semBCreate(SEM_Q_FIFO, SEM_EMPTY);
    if (!g_work_sem_vx) return -1;

    g_frame_queue = msgQCreate(32, AB_MAX_FRAME_BYTES, MSG_Q_FIFO);
    if (!g_frame_queue) return -1;

    /* GOOD: static stack size specified */
    if (taskSpawn("abCodec", AB_TASK_PRIO, 0, AB_STACK_SIZE,
                   (FUNCPTR)ab_codec_vx_task, 0,0,0,0,0,0,0,0,0,0) == TASK_ID_ERROR)
        return -1;

    return 0;
}

void ab_codec_vx_task(void) {
    uint8_t in_buf[AB_MAX_FRAME_BYTES];
    uint8_t out_buf[AB_MAX_FRAME_BYTES];
    size_t  out_len;

    while (1) {
        int bytes = msgQReceive(g_frame_queue, (char*)in_buf,
                                 AB_MAX_FRAME_BYTES, WAIT_FOREVER);
        if (bytes > 0) {
            abcodec_compress(in_buf, (size_t)bytes, out_buf, &out_len);
        }
    }
}

#endif /* VXWORKS */

/* ── FreeRTOS HAL ────────────────────────────────────────────────────── */
#if defined(FREERTOS)

static SemaphoreHandle_t g_work_sem_fr = NULL;
static QueueHandle_t     g_frame_queue_fr = NULL;

/* GOOD: statically allocated FreeRTOS task */
static StackType_t  g_task_stack[AB_STACK_SIZE / sizeof(StackType_t)];
static StaticTask_t g_task_tcb;

static void ab_codec_fr_task(void* arg) {
    (void)arg;
    uint8_t in_buf[AB_MAX_FRAME_BYTES];
    uint8_t out_buf[AB_MAX_FRAME_BYTES];
    size_t  out_len;

    for (;;) {
        /* GOOD: non-blocking receive with timeout */
        if (xQueueReceive(g_frame_queue_fr, in_buf, pdMS_TO_TICKS(10))) {
            abcodec_compress(in_buf, AB_MAX_FRAME_BYTES, out_buf, &out_len);
        }
        taskYIELD();
    }
}

int ab_hal_init_freertos(void) {
    /* GOOD: static semaphore and static queue storage */
    static StaticSemaphore_t sem_buf;
    static StaticQueue_t     q_buf;
    static uint8_t           q_storage[32 * AB_MAX_FRAME_BYTES];

    g_work_sem_fr   = xSemaphoreCreateBinaryStatic(&sem_buf);
    g_frame_queue_fr = xQueueCreateStatic(32, AB_MAX_FRAME_BYTES,
                                           q_storage, &q_buf);

    xTaskCreateStatic(ab_codec_fr_task, "abCodec",
                      AB_STACK_SIZE / sizeof(StackType_t),
                      NULL, AB_TASK_PRIO, g_task_stack, &g_task_tcb);
    return 0;
}

#endif /* FREERTOS */
`,
  },

  {
    path: "abcodec/src/telemetry_transport.cpp",
    content: `/**
 * telemetry_transport.cpp — Grid Telemetry Transport Layer
 *
 * Transmits compressed Guardian Posse frames over the substation backhaul.
 * Supports DNP3, IEC 61850 GOOSE, and raw UDP modes.
 *
 * PORTING NOTE: Several Berkeley socket calls present for host integration
 * testing. Replace with VxWorks sockLib / lwIP on-target.
 */

#include "abcodec.h"
#include <string.h>
#include <stdint.h>

/* FLAGGED: POSIX networking headers — not available in bare-metal RTOS */
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <errno.h>
#include <sys/select.h>

#define AB_TRANSPORT_PORT    5004u
#define AB_MAX_PACKET_BYTES  1500u
#define AB_TX_QUEUE_DEPTH    64u
#define AB_RX_TIMEOUT_MS     50u

/* ── Static transport state (GOOD: no heap for buffers) ──────────────── */
static int            g_sock_fd     = -1;
static uint8_t        g_tx_buf[AB_MAX_PACKET_BYTES];
static uint8_t        g_rx_buf[AB_MAX_PACKET_BYTES];
static struct sockaddr_in g_remote_addr;

/* ── Packet header ───────────────────────────────────────────────────── */
typedef struct __attribute__((packed)) {
    uint8_t  magic[2];    /* 0xAB 0xC0 */
    uint8_t  version;
    uint8_t  flags;
    uint16_t seq;
    uint16_t payload_len;
    uint32_t timestamp_ms;
    uint32_t crc32;
} AbPacketHeader;

/* ── ab_transport_init ──────────────────────────────────────────────── */
int ab_transport_init(const char* remote_ip, uint16_t port) {
    /* FLAGGED: socket() — BSD API not available on bare-metal RTOS */
    g_sock_fd = socket(AF_INET, SOCK_DGRAM, 0);
    if (g_sock_fd < 0) return -1;

    memset(&g_remote_addr, 0, sizeof(g_remote_addr));
    g_remote_addr.sin_family      = AF_INET;
    g_remote_addr.sin_port        = htons(port ? port : AB_TRANSPORT_PORT);
    g_remote_addr.sin_addr.s_addr = inet_addr(remote_ip);

    int opt = 1;
    setsockopt(g_sock_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
    return 0;
}

/* ── ab_transport_send ──────────────────────────────────────────────── */
int ab_transport_send(const uint8_t* payload, size_t payload_len,
                       uint16_t seq) {
    if (g_sock_fd < 0 || !payload) return -1;
    if (sizeof(AbPacketHeader) + payload_len > AB_MAX_PACKET_BYTES) return -1;

    AbPacketHeader* hdr = (AbPacketHeader*)g_tx_buf;
    hdr->magic[0]    = 0xAB;
    hdr->magic[1]    = 0xC0;
    hdr->version     = 1;
    hdr->flags       = 0;
    hdr->seq         = seq;
    hdr->payload_len = (uint16_t)payload_len;
    hdr->timestamp_ms = 0; /* filled by caller layer */
    hdr->crc32        = 0; /* TODO: implement CRC32 */

    memcpy(g_tx_buf + sizeof(AbPacketHeader), payload, payload_len);

    /* FLAGGED: sendto() — blocking syscall in task context */
    ssize_t sent = sendto(g_sock_fd, g_tx_buf,
                           sizeof(AbPacketHeader) + payload_len, 0,
                           (struct sockaddr*)&g_remote_addr,
                           sizeof(g_remote_addr));
    return (sent > 0) ? 0 : -1;
}

/* ── ab_transport_recv ──────────────────────────────────────────────── */
int ab_transport_recv(uint8_t* out, size_t* out_len, int timeout_ms) {
    if (g_sock_fd < 0 || !out || !out_len) return -1;

    /* FLAGGED: select() — not universally available on RTOS targets */
    fd_set rfds;
    struct timeval tv;
    FD_ZERO(&rfds);
    FD_SET(g_sock_fd, &rfds);
    tv.tv_sec  = timeout_ms / 1000;
    tv.tv_usec = (timeout_ms % 1000) * 1000;

    int ready = select(g_sock_fd + 1, &rfds, NULL, NULL, &tv);
    if (ready <= 0) return (ready == 0) ? AB_ERR_TIMEOUT : -1;

    /* FLAGGED: recv() — blocking I/O */
    ssize_t n = recv(g_sock_fd, g_rx_buf, AB_MAX_PACKET_BYTES, 0);
    if (n < (ssize_t)sizeof(AbPacketHeader)) return AB_ERR_BAD_FRAME;

    const AbPacketHeader* hdr = (const AbPacketHeader*)g_rx_buf;
    if (hdr->magic[0] != 0xAB || hdr->magic[1] != 0xC0) return AB_ERR_BAD_FRAME;

    size_t copy_len = hdr->payload_len;
    if (copy_len > AB_MAX_PACKET_BYTES - sizeof(AbPacketHeader)) copy_len = 0;
    memcpy(out, g_rx_buf + sizeof(AbPacketHeader), copy_len);
    *out_len = copy_len;
    return 0;
}

/* ── ab_transport_close ─────────────────────────────────────────────── */
void ab_transport_close(void) {
    if (g_sock_fd >= 0) {
        /* FLAGGED: close() — POSIX only */
        close(g_sock_fd);
        g_sock_fd = -1;
    }
}
`,
  },

  {
    path: "abcodec/config/FreeRTOSConfig.h",
    content: `/**
 * FreeRTOSConfig.h — Guardian Posse Grid-Edge FreeRTOS Configuration
 *
 * Tuned for Cortex-M4/M7 substation controllers running the AbCodec
 * at up to 400 Hz telemetry compaction rate.
 *
 * Reference: FreeRTOS Real Time Kernel V10.5.1
 */
#ifndef FREERTOS_CONFIG_H
#define FREERTOS_CONFIG_H

/* ── Scheduler ─────────────────────────────────────────────────────── */
#define configUSE_PREEMPTION             1
#define configUSE_TIME_SLICING           0    /* GOOD: disabled for determinism */
#define configUSE_TICKLESS_IDLE          0
#define configCPU_CLOCK_HZ               ( (uint32_t) 168000000 )
#define configTICK_RATE_HZ               ( (TickType_t) 1000 )
#define configMAX_PRIORITIES             8

/* ── Memory ────────────────────────────────────────────────────────── */
/* GOOD: static allocation mode — no heap allocator in production */
#define configSUPPORT_STATIC_ALLOCATION  1
#define configSUPPORT_DYNAMIC_ALLOCATION 0
#define configTOTAL_HEAP_SIZE            0    /* GOOD: heap disabled */

/* ── Stack overflow detection ──────────────────────────────────────── */
/* GOOD: aggressive stack checking enabled */
#define configCHECK_FOR_STACK_OVERFLOW   2
#define configMINIMAL_STACK_SIZE         256
#define configMAX_TASK_NAME_LEN          16

/* ── Hooks ─────────────────────────────────────────────────────────── */
/* GOOD: all safety hooks enabled */
#define configUSE_MALLOC_FAILED_HOOK     1
#define configUSE_IDLE_HOOK              0
#define configUSE_TICK_HOOK              0

/* ── API enables ────────────────────────────────────────────────────── */
#define configUSE_MUTEXES                1
#define configUSE_RECURSIVE_MUTEXES      0
#define configUSE_COUNTING_SEMAPHORES    1
#define configUSE_QUEUE_SETS             0
#define configUSE_TASK_NOTIFICATIONS     1
#define INCLUDE_vTaskDelay               1
#define INCLUDE_vTaskSuspend             1
#define INCLUDE_xTaskGetHandle           0

/* ── Cortex-M interrupt priority ───────────────────────────────────── */
#define configLIBRARY_LOWEST_INTERRUPT_PRIORITY  15
#define configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY 5
#define configKERNEL_INTERRUPT_PRIORITY  \
    ( configLIBRARY_LOWEST_INTERRUPT_PRIORITY << (8 - 4) )
#define configMAX_SYSCALL_INTERRUPT_PRIORITY \
    ( configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY << (8 - 4) )

/* ── Trace / debug (production: all off) ───────────────────────────── */
#define configUSE_TRACE_FACILITY         0
#define configUSE_STATS_FORMATTING_FUNCTIONS 0
#define configGENERATE_RUN_TIME_STATS    0
#define configRECORD_STACK_HIGH_ADDRESS  0

#endif /* FREERTOS_CONFIG_H */
`,
  },

  {
    path: "abcodec/src/ab_model.cpp",
    content: `/**
 * ab_model.cpp — Guardian Posse Model Weight Loader
 *
 * Loads quantised ML model weights from flash / NVRAM at boot.
 * The model encodes the compaction policy for the connected sensor class.
 */

#include "ab_model.h"
#include <string.h>
#include <stdlib.h>

/* FLAGGED: stdio for flash-read diagnostics — not available in strict RTOS builds */
#include <stdio.h>

/* ── Model registry (GOOD: static, read-only) ───────────────────────── */
typedef struct {
    const char*  name;
    uint32_t     weight_count;
    const float* weights_ro;  /* stored in flash / .rodata */
} AbModelEntry;

/* Forward-declared model tables (defined in generated ab_model_data.c) */
extern const float   AB_MODEL_DNP3_WEIGHTS[];
extern const uint32_t AB_MODEL_DNP3_COUNT;
extern const float   AB_MODEL_PMU_WEIGHTS[];
extern const uint32_t AB_MODEL_PMU_COUNT;

static const AbModelEntry MODEL_REGISTRY[] = {
    { "dnp3_v1",  0, AB_MODEL_DNP3_WEIGHTS },  /* count filled at runtime */
    { "pmu_v2",   0, AB_MODEL_PMU_WEIGHTS  },
};
static const size_t MODEL_REGISTRY_SIZE =
    sizeof(MODEL_REGISTRY) / sizeof(MODEL_REGISTRY[0]);

/* FLAGGED: malloc used for model staging buffer */
static float* g_stage_buf   = NULL;
static size_t  g_stage_count = 0;

/* ── ab_model_load ──────────────────────────────────────────────────── */
int ab_model_load(const char* name, float** weights_out, uint32_t* count_out) {
    if (!name || !weights_out || !count_out) return -1;

    for (size_t i = 0; i < MODEL_REGISTRY_SIZE; i++) {
        if (strncmp(MODEL_REGISTRY[i].name, name, 32) != 0) continue;

        /* FLAGGED: printf in model load — blocked in RTOS builds */
        printf("[ab_model] loading '%s'\\n", name);

        uint32_t n = (i == 0) ? AB_MODEL_DNP3_COUNT : AB_MODEL_PMU_COUNT;

        /* FLAGGED: malloc for staging — prefer static pool on RTOS */
        if (g_stage_buf) free(g_stage_buf);
        g_stage_buf = (float*)malloc(n * sizeof(float));
        if (!g_stage_buf) {
            printf("[ab_model] ERROR: malloc(%u floats) failed\\n", n);
            return -1;
        }

        memcpy(g_stage_buf, MODEL_REGISTRY[i].weights_ro, n * sizeof(float));
        g_stage_count  = n;
        *weights_out   = g_stage_buf;
        *count_out     = n;

        /* FLAGGED: non-reentrant strtok for name parsing */
        char name_copy[64];
        strncpy(name_copy, name, 63);
        char* part = strtok(name_copy, "_");
        (void)part;

        return 0;
    }
    return -1;  /* not found */
}

/* ── ab_model_unload ────────────────────────────────────────────────── */
void ab_model_unload(void) {
    /* GOOD: paired free — matches malloc in ab_model_load */
    if (g_stage_buf) {
        free(g_stage_buf);
        g_stage_buf   = NULL;
        g_stage_count = 0;
    }
}
`,
  },

  {
    path: "abcodec/src/ab_cmmc_crypto.cpp",
    content: `/**
 * ab_cmmc_crypto.cpp — CMMC-Required Cryptographic Primitives
 *
 * SC.L2-3.13.10: Session keys and handshake for the backhaul tunnel.
 * SC.L2-3.13.8:  Transmission confidentiality (AES-128-CTR over DNP3).
 *
 * IMPORTANT: This module is a PLACEHOLDER. A FIPS 140-2 validated module
 * (e.g. wolfSSL FIPS, Mbed TLS validated build) MUST replace these stubs
 * before production deployment. These functions do NOT provide real security.
 */

#include "ab_cmmc_crypto.h"
#include <string.h>
#include <stdint.h>

/* FLAGGED: custom crypto — CMMC SC.L2-3.13.10 requires FIPS-validated module */

/* ── Stub key store (FLAGGED: keys in .bss — must be in secure enclave) ─── */
static uint8_t g_session_key[16];
static uint8_t g_iv[16];
static bool    g_key_set = false;

/* ── ab_crypto_set_key ──────────────────────────────────────────────── */
int ab_crypto_set_key(const uint8_t* key, size_t key_len) {
    if (!key || key_len != 16) return -1;
    memcpy(g_session_key, key, 16);
    memset(g_iv, 0, sizeof(g_iv));
    g_key_set = true;
    return 0;
}

/* ── ab_crypto_encrypt ──────────────────────────────────────────────── */
/* FLAGGED: XOR cipher stub — NOT AES, NOT FIPS-validated */
int ab_crypto_encrypt(const uint8_t* in, uint8_t* out, size_t len) {
    if (!g_key_set || !in || !out) return -1;
    for (size_t i = 0; i < len; i++) {
        out[i] = in[i] ^ g_session_key[i % 16];  /* XOR placeholder only */
    }
    return 0;
}

/* ── ab_crypto_decrypt ──────────────────────────────────────────────── */
int ab_crypto_decrypt(const uint8_t* in, uint8_t* out, size_t len) {
    /* FLAGGED: symmetric XOR is trivially reversible — not production crypto */
    return ab_crypto_encrypt(in, out, len);
}

/* ── ab_crypto_hmac_sha256_stub ─────────────────────────────────────── */
/* FLAGGED: HMAC stub — does NOT implement SHA-256 */
int ab_crypto_hmac_stub(const uint8_t* data, size_t data_len,
                         const uint8_t* key,  size_t key_len,
                         uint8_t* mac_out) {
    if (!data || !key || !mac_out) return -1;
    /* Trivial XOR fold — NOT HMAC-SHA-256, NOT suitable for production */
    memset(mac_out, 0, 32);
    for (size_t i = 0; i < data_len; i++) {
        mac_out[i % 32] ^= data[i] ^ key[i % key_len];
    }
    return 0;
}
`,
  },

  {
    path: "abcodec/include/ab_model.h",
    content: `/**
 * ab_model.h — Model loader API
 */
#ifndef AB_MODEL_H
#define AB_MODEL_H
#include <stdint.h>

int  ab_model_load(const char* name, float** weights_out, uint32_t* count_out);
void ab_model_unload(void);

#endif
`,
  },

  {
    path: "abcodec/include/ab_cmmc_crypto.h",
    content: `/**
 * ab_cmmc_crypto.h — Crypto stub API (REPLACE with FIPS module before prod)
 */
#ifndef AB_CMMC_CRYPTO_H
#define AB_CMMC_CRYPTO_H
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>

int ab_crypto_set_key(const uint8_t* key, size_t key_len);
int ab_crypto_encrypt(const uint8_t* in, uint8_t* out, size_t len);
int ab_crypto_decrypt(const uint8_t* in, uint8_t* out, size_t len);
int ab_crypto_hmac_stub(const uint8_t* data, size_t data_len,
                         const uint8_t* key,  size_t key_len,
                         uint8_t* mac_out);
#endif
`,
  },
];

/** Total file count for display */
export const AB_SDK_FILE_COUNT = AB_SDK_EXAMPLE.length;

/** Total byte count for display */
export const AB_SDK_TOTAL_BYTES = AB_SDK_EXAMPLE.reduce(
  (acc, f) => acc + f.content.length,
  0,
);
