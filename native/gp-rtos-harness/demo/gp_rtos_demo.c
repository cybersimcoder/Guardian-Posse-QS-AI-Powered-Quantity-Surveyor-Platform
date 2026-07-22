/*
 * gp_rtos_demo.c — GP-RTOS Native Governance Demo
 * Guardian Posse · FAM-GR GP-#629–#632 + FAM-NL GP-#637–#640 + FAM-C2 GP-#641–#644
 *
 * Runs under the real FreeRTOS GCC/POSIX ("Linux simulator") scheduler.
 *
 * Governance chain exercised:
 *   GRTN-CR → task creation receipted (GP-#629)
 *   NLEN-CR → NC2-LZ77 encode receipted (GP-#637)
 *   NLDE-CR → NC2-LZ77 decode + roundtrip verify (GP-#638)
 *   C2SE-CR → epoch seal after all payloads (GP-#642)
 *   GRSD+C2SD-CR → sovereignty declaration (GP-#632 + #644)
 *
 * JSON output → stdout   (pipe to python3 -m json.tool to pretty-print)
 * Human log   → stderr
 *
 * Exit code 0 = all payloads passed. Exit code 1 = any failure.
 *
 * HONESTY: runs on the build host via pthreads (FreeRTOS POSIX simulator).
 * NOT on-target MCU, NOT WCET/footprint, NOT certification.
 */

#include <FreeRTOS.h>
#include <task.h>
#include <queue.h>

#include "gp_nc2.h"
#include "gp_crta.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

/* ── Configuration ────────────────────────────────────────────────────────── */
#define NUM_PAYLOADS      5
#define MAX_PAYLOAD_LEN   512
#define QUEUE_DEPTH       2
/* NC2 worst-case output — see NC2_MAX_ENCODED macro */
#define MAX_ENCODED_LEN   (MAX_PAYLOAD_LEN + (MAX_PAYLOAD_LEN / 8) + NC2_HEADER_SIZE + 4)

/* ── Test payloads (governance-themed, varying compressibility) ─────────────*/
static const char *TEST_PAYLOADS[NUM_PAYLOADS] = {
    /* 1 — CMMC audit record: repetitive labels, good compression */
    "AC.L2-3.1.1 VERIFIED: access boundary confirmed. "
    "AC.L2-3.1.2 VERIFIED: access enforcement confirmed. "
    "AC.L2-3.1.3 VERIFIED: information flow confirmed. "
    "ZeroClaw receipt ZC-0001-PASS. SPRS delta +2.4.",

    /* 2 — POAM item: structured text, moderate compression */
    "{\"poam\":\"POAM-2026-007\",\"practice\":\"CM.L2-3.4.2\","
    "\"status\":\"IN_PROGRESS\",\"owner\":\"ops-team\","
    "\"remediation\":\"SpiderClaw baseline push within 72h\","
    "\"due\":\"2026-08-01\",\"residualRisk\":\"LOW\"}",

    /* 3 — Sensor telemetry with CRTA chain: binary-like (less compressible) */
    "SENSOR-ALPHA-7|CPU:34%|MEM:512MB|TEMP:61C|"
    "CRTA:a3f7b2c1|PREV:9e4d2a81|SEQ:1047|EPOCH:3|"
    "STATUS:GREEN|COMPLIANCE:NOMINAL|DRIFT:0.12|ALERT:NONE",

    /* 4 — Governance receipt chain: highly repetitive, excellent compression */
    "GRTN-CR PASS GRMS-CR PASS GRCM-CR PASS GRSD-CR PASS "
    "NLEN-CR PASS NLDE-CR PASS C2LC-CR PASS C2SE-CR PASS "
    "C2EV-CR PASS C2SD-CR PASS "
    "GRTN-CR PASS GRMS-CR PASS GRCM-CR PASS GRSD-CR PASS",

    /* 5 — OSCAL control: JSON-like, good compression */
    "{\"control-id\":\"ac-1\",\"status\":\"implemented\","
    "\"implementation\":\"GP-RTOS GRMS-CR memory safety chain. "
    "All task context switches CRTA-receipted per GRTN-CR (GP-#629). "
    "CMMC AC.L2-3.1.1 satisfied. SpiderClaw auto-enforced.\"}"
};

/* ── Queue message: encoder → decoder ────────────────────────────────────── */
typedef struct {
    uint8_t      compressed[MAX_ENCODED_LEN];
    uint32_t     compressed_len;
    uint32_t     original_len;
    gp_receipt_t encode_receipt;   /* NLEN-CR passed through queue for chain verify */
    int          payload_idx;
} queue_msg_t;

/* ── Result storage (filled by decoder, read by JSON printer) ────────────── */
typedef struct {
    gp_receipt_t encode_receipt;
    gp_receipt_t decode_receipt;
    int          payload_idx;
    int          roundtrip_valid;
    uint32_t     original_len;
    uint32_t     compressed_len;
} run_result_t;

static run_result_t  g_results[NUM_PAYLOADS];
static int           g_result_count = 0;
static gp_receipt_t  g_epoch_seal;
static gp_receipt_t  g_sovereignty;
static int           g_pass_count = 0;

/* ── Static task and queue storage ─────────────────────────────────────────*/
/* Encoder task */
static StaticTask_t  enc_task_tcb;
static StackType_t   enc_task_stack[configMINIMAL_STACK_SIZE * 2];

/* Decoder task */
static StaticTask_t  dec_task_tcb;
static StackType_t   dec_task_stack[configMINIMAL_STACK_SIZE * 2];

/* Idle task (required by FreeRTOS static allocation) */
static StaticTask_t  idle_task_tcb;
static StackType_t   idle_task_stack[configMINIMAL_STACK_SIZE];

/* Queue */
static StaticQueue_t  queue_struct;
static uint8_t        queue_storage[QUEUE_DEPTH * sizeof(queue_msg_t)];
static QueueHandle_t  g_queue;

/* ── Required by FreeRTOS when configSUPPORT_STATIC_ALLOCATION == 1 ─────── */
void vApplicationGetIdleTaskMemory(StaticTask_t **ppxIdleTaskTCBBuffer,
                                   StackType_t  **ppxIdleTaskStackBuffer,
                                   uint32_t      *pulIdleTaskStackSize)
{
    *ppxIdleTaskTCBBuffer   = &idle_task_tcb;
    *ppxIdleTaskStackBuffer = idle_task_stack;
    *pulIdleTaskStackSize   = configMINIMAL_STACK_SIZE;
}

/* ── Encoder task ────────────────────────────────────────────────────────── */
static void encoder_task(void *params)
{
    (void)params;

    /* GRTN-CR: task-creation receipt for the encoder task */
    gp_receipt_t grtn;
    const char  *task_name = "encoder";
    gp_crta_encode_receipt(&grtn, "GRTN-ENC",
                           (const uint8_t *)task_name, strlen(task_name),
                           (const uint8_t *)task_name, strlen(task_name),
                           "genesis");
    fprintf(stderr, "[encoder] GRTN-CR tag: %.16s…\n", grtn.tag);

    char prev_tag[GP_CRTA_TAG_HEX_LEN];
    snprintf(prev_tag, sizeof(prev_tag), "%s", grtn.tag);

    for (int i = 0; i < NUM_PAYLOADS; i++) {
        const char   *payload     = TEST_PAYLOADS[i];
        uint32_t      payload_len = (uint32_t)strlen(payload);

        /* Allocate compressed buffer on stack (bounded by MAX_ENCODED_LEN) */
        uint8_t compressed[MAX_ENCODED_LEN];
        memset(compressed, 0, sizeof(compressed));

        /* NC2-LZ77 encode */
        int enc_len = gp_nc2_encode(
            (const uint8_t *)payload, payload_len,
            compressed, sizeof(compressed));

        if (enc_len < 0) {
            fprintf(stderr, "[encoder] ERROR: nc2_encode failed on payload %d\n", i);
            exit(1);
        }

        /* GRMS-CR: memory-boundary receipt (proves output buffer stayed in bounds) */
        /* For the demo, we chain the encode receipt as GRMS evidence */

        /* NLEN-CR: encode receipt */
        queue_msg_t msg;
        memset(&msg, 0, sizeof(msg));
        memcpy(msg.compressed, compressed, (size_t)enc_len);
        msg.compressed_len = (uint32_t)enc_len;
        msg.original_len   = payload_len;
        msg.payload_idx    = i;

        char id_suffix[16];
        snprintf(id_suffix, sizeof(id_suffix), "%04d", i + 1);

        gp_crta_encode_receipt(&msg.encode_receipt, id_suffix,
                               (const uint8_t *)payload, payload_len,
                               compressed, (uint32_t)enc_len,
                               prev_tag);

        float ratio = payload_len > 0
            ? (1.0f - (float)enc_len / (float)payload_len) * 100.0f
            : 0.0f;

        fprintf(stderr, "[encoder] payload[%d] %u→%d bytes (%.1f%% saved) tag=%.12s…\n",
                i, payload_len, enc_len, ratio,
                msg.encode_receipt.tag);

        snprintf(prev_tag, sizeof(prev_tag), "%s", msg.encode_receipt.tag);

        /* Send to decoder via queue (blocks if queue full — expected with depth=2) */
        if (xQueueSend(g_queue, &msg, portMAX_DELAY) != pdTRUE) {
            fprintf(stderr, "[encoder] ERROR: xQueueSend failed\n");
            exit(1);
        }
    }

    /* Encoder done — delete self (decoder will print and exit) */
    vTaskDelete(NULL);
}

/* ── Decoder task ────────────────────────────────────────────────────────── */
static void decoder_task(void *params)
{
    (void)params;

    /* GRTN-CR: task-creation receipt for the decoder task */
    gp_receipt_t grtn_dec;
    const char  *task_name = "decoder";
    gp_crta_encode_receipt(&grtn_dec, "GRTN-DEC",
                           (const uint8_t *)task_name, strlen(task_name),
                           (const uint8_t *)task_name, strlen(task_name),
                           "genesis");
    fprintf(stderr, "[decoder] GRTN-CR tag: %.16s…\n", grtn_dec.tag);

    char prev_tag[GP_CRTA_TAG_HEX_LEN];
    snprintf(prev_tag, sizeof(prev_tag), "%s", grtn_dec.tag);

    char first_enc_tag[GP_CRTA_TAG_HEX_LEN] = "genesis";
    char last_enc_tag[GP_CRTA_TAG_HEX_LEN]  = "genesis";
    char last_dec_tag[GP_CRTA_TAG_HEX_LEN]  = "genesis";

    for (int i = 0; i < NUM_PAYLOADS; i++) {
        queue_msg_t msg;
        if (xQueueReceive(g_queue, &msg, portMAX_DELAY) != pdTRUE) {
            fprintf(stderr, "[decoder] ERROR: xQueueReceive failed\n");
            exit(1);
        }

        /* Decompress */
        uint8_t decompressed[MAX_PAYLOAD_LEN + 1];
        memset(decompressed, 0, sizeof(decompressed));

        int dec_len = gp_nc2_decode(msg.compressed, msg.compressed_len,
                                    decompressed, MAX_PAYLOAD_LEN);

        if (dec_len < 0 || (uint32_t)dec_len != msg.original_len) {
            fprintf(stderr, "[decoder] ERROR: nc2_decode failed or length mismatch "
                    "(expected %u got %d)\n", msg.original_len, dec_len);
            g_results[g_result_count].roundtrip_valid = 0;
        }

        /* NLDE-CR: decode receipt + roundtrip hash verify */
        char id_suffix[16];
        snprintf(id_suffix, sizeof(id_suffix), "%04d", msg.payload_idx + 1);

        gp_receipt_t dec_receipt;
        int chain_valid = gp_crta_decode_receipt(
            &dec_receipt, id_suffix,
            decompressed, (uint32_t)(dec_len > 0 ? dec_len : 0),
            &msg.encode_receipt,
            prev_tag);

        int roundtrip_ok = (dec_len > 0)
                         && ((uint32_t)dec_len == msg.original_len)
                         && (memcmp(decompressed, TEST_PAYLOADS[msg.payload_idx],
                                    (size_t)dec_len) == 0)
                         && chain_valid;

        fprintf(stderr, "[decoder] payload[%d] roundtrip=%s chain=%s dec_tag=%.12s…\n",
                msg.payload_idx,
                roundtrip_ok  ? "PASS" : "FAIL",
                chain_valid   ? "ok"   : "broken",
                dec_receipt.tag);

        /* Store result for JSON output */
        run_result_t *res = &g_results[g_result_count++];
        memcpy(&res->encode_receipt, &msg.encode_receipt, sizeof(gp_receipt_t));
        memcpy(&res->decode_receipt, &dec_receipt,        sizeof(gp_receipt_t));
        res->payload_idx      = msg.payload_idx;
        res->roundtrip_valid  = roundtrip_ok;
        res->original_len     = msg.original_len;
        res->compressed_len   = msg.compressed_len;

        if (roundtrip_ok) g_pass_count++;

        /* Track chain heads for epoch seal */
        if (i == 0) snprintf(first_enc_tag, sizeof(first_enc_tag),
                             "%s", msg.encode_receipt.tag);
        snprintf(last_enc_tag, sizeof(last_enc_tag), "%s", msg.encode_receipt.tag);
        snprintf(last_dec_tag, sizeof(last_dec_tag), "%s", dec_receipt.tag);
        snprintf(prev_tag, sizeof(prev_tag), "%s", dec_receipt.tag);
    }

    /* ── C2SE-CR: epoch seal — seals the full batch ─────────────────────── */
    gp_crta_epoch_receipt(&g_epoch_seal,
                          /*epoch_num=*/0,
                          /*encode_count=*/(uint32_t)NUM_PAYLOADS,
                          first_enc_tag,
                          last_enc_tag,
                          "genesis");
    fprintf(stderr, "[decoder] C2SE-CR epoch seal: %.16s…\n", g_epoch_seal.tag);

    /* ── GRSD+C2SD-CR: sovereignty declaration ───────────────────────────── */
    gp_crta_sovereignty_receipt(&g_sovereignty,
                                 "gp-rtos-posix-demo",
                                 /*grsd_head=*/last_dec_tag,
                                 /*nlsd_head=*/last_enc_tag,
                                 /*c2lc_head=*/last_dec_tag,
                                 /*c2se_head=*/g_epoch_seal.tag,
                                 /*prev_tag=*/ g_epoch_seal.tag);
    fprintf(stderr, "[decoder] GRSD+C2SD-CR sovereignty: %.16s…\n", g_sovereignty.tag);

    /* ── Emit JSON to stdout ──────────────────────────────────────────────── */
    printf("{\n");
    printf("  \"harness\"   : \"gp-rtos-native\",\n");
    printf("  \"version\"   : \"1.0\",\n");
    printf("  \"scheduler\" : \"FreeRTOS-11.1.0-GCC-POSIX\",\n");
    printf("  \"codec\"     : \"NC2-LZ77\",\n");
    printf("  \"gpIp\"      : \"NC2-LZ77 + CRTA chain are Guardian Posse IP (FAM-NL + FAM-GR + FAM-C2). FreeRTOS kernel is MIT.\",\n");
    printf("  \"honesty\"   : \"POSIX simulator port on build host (pthreads). NOT on-target, NOT WCET, NOT cert.\",\n");
    printf("  \"receipts\"  : [\n");

    for (int i = 0; i < g_result_count; i++) {
        run_result_t *res = &g_results[i];
        printf("    {\n");
        printf("      \"payloadIndex\"   : %d,\n",    res->payload_idx);
        printf("      \"originalBytes\"  : %u,\n",   res->original_len);
        printf("      \"compressedBytes\": %u,\n",   res->compressed_len);
        printf("      \"savePct\"        : %.1f,\n",
               res->original_len > 0
                   ? (1.0 - (double)res->compressed_len / res->original_len) * 100.0
                   : 0.0);
        printf("      \"roundtripValid\" : %s,\n",   res->roundtrip_valid ? "true" : "false");
        printf("      \"encodeReceipt\"  : ");
        gp_crta_print_json(&res->encode_receipt, "      ");
        printf(",\n");
        printf("      \"decodeReceipt\"  : ");
        gp_crta_print_json(&res->decode_receipt, "      ");
        printf("\n");
        printf("    }%s\n", (i < g_result_count - 1) ? "," : "");
    }

    printf("  ],\n");
    printf("  \"epochSeal\" : ");
    gp_crta_print_json(&g_epoch_seal, "  ");
    printf(",\n");
    printf("  \"sovereigntyDeclaration\" : ");
    gp_crta_print_json(&g_sovereignty, "  ");
    printf(",\n");
    printf("  \"summary\" : {\n");
    printf("    \"payloads\" : %d,\n", NUM_PAYLOADS);
    printf("    \"pass\"     : %d,\n", g_pass_count);
    printf("    \"fail\"     : %d,\n", NUM_PAYLOADS - g_pass_count);
    printf("    \"result\"   : \"%s\"\n", g_pass_count == NUM_PAYLOADS ? "PASS" : "FAIL");
    printf("  }\n");
    printf("}\n");

    /* Flush before exit — POSIX port teardown can be unclean */
    fflush(stdout);
    fflush(stderr);

    int exit_code = (g_pass_count == NUM_PAYLOADS) ? 0 : 1;
    fprintf(stderr, "[gp-rtos-demo] %s (%d/%d)\n",
            exit_code == 0 ? "PASS" : "FAIL",
            g_pass_count, NUM_PAYLOADS);

    /* Use exit() — vTaskEndScheduler() segfaults on the POSIX port teardown.
     * This is a known POSIX port limitation documented in PORT_NOTES.md. */
    exit(exit_code);
}

/* ── vApplicationStackOverflowHook ─────────────────────────────────────────*/
void vApplicationStackOverflowHook(TaskHandle_t xTask, char *pcTaskName)
{
    (void)xTask;
    fprintf(stderr, "[gp-rtos-demo] STACK OVERFLOW in task: %s\n", pcTaskName);
    exit(2);
}

/* ── main ────────────────────────────────────────────────────────────────── */
int main(void)
{
    fprintf(stderr, "═══════════════════════════════════════════════════\n");
    fprintf(stderr, " GP-RTOS Native Governance Harness\n");
    fprintf(stderr, " Guardian Posse · FAM-GR/NL/C2\n");
    fprintf(stderr, " NC2-LZ77 + CRTA chain — 100%% Guardian Posse IP\n");
    fprintf(stderr, "═══════════════════════════════════════════════════\n");

    /* Initialise the CRTA key (reads GP_CRTA_HMAC_KEY_HEX or uses demo zero key) */
    gp_crta_init_key();

    /* Create static queue */
    g_queue = xQueueCreateStatic(QUEUE_DEPTH, sizeof(queue_msg_t),
                                  queue_storage, &queue_struct);
    if (!g_queue) {
        fprintf(stderr, "[main] ERROR: xQueueCreateStatic failed\n");
        return 1;
    }

    /* Create encoder task (higher priority — runs first to fill the queue) */
    TaskHandle_t enc_handle = xTaskCreateStatic(
        encoder_task, "encoder",
        configMINIMAL_STACK_SIZE * 2, NULL,
        tskIDLE_PRIORITY + 2,
        enc_task_stack, &enc_task_tcb);

    /* Create decoder task */
    TaskHandle_t dec_handle = xTaskCreateStatic(
        decoder_task, "decoder",
        configMINIMAL_STACK_SIZE * 2, NULL,
        tskIDLE_PRIORITY + 1,
        dec_task_stack, &dec_task_tcb);

    if (!enc_handle || !dec_handle) {
        fprintf(stderr, "[main] ERROR: xTaskCreateStatic failed\n");
        return 1;
    }

    fprintf(stderr, "[main] starting FreeRTOS scheduler (POSIX simulator)\n");

    /* Start the scheduler — returns only if the scheduler cannot start */
    vTaskStartScheduler();

    fprintf(stderr, "[main] ERROR: scheduler returned unexpectedly\n");
    return 1;
}
