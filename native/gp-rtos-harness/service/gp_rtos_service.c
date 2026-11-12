/*
 * Mac host service candidate. Runs the vendored FreeRTOS POSIX scheduler with
 * one statically allocated worker. --roundtrip accepts bounded bytes on stdin;
 * authorization belongs to the separately verified Hub bridge, never this
 * binary. No listener, shell, credential fallback or Hub write path.
 */
#include <FreeRTOS.h>
#include <task.h>
#include "gp_nc2.h"
#include "gp_sha256.h"
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifdef GP_RTOS_NATIVE_ADMISSION
#include "gp_native_admission.h"
#endif

static StaticTask_t worker_tcb, idle_tcb;
static StackType_t worker_stack[configMINIMAL_STACK_SIZE * 2];
static StackType_t idle_stack[configMINIMAL_STACK_SIZE];
static int once = 0;
static int roundtrip = 0;
#ifdef GP_RTOS_NATIVE_ADMISSION
#define JOB_MAX_BYTES 4096u
#else
#define JOB_MAX_BYTES 65536u
#endif
static uint8_t job_input[JOB_MAX_BYTES + 1u];
static uint8_t job_encoded[NC2_MAX_ENCODED(JOB_MAX_BYTES)];
static uint8_t job_decoded[JOB_MAX_BYTES];
static uint32_t job_size;

static void digest_hex(const uint8_t *data, size_t size, char out[65])
{
    uint8_t digest[32];
    gp_sha256(data, size, digest);
    for (unsigned i = 0; i < 32; ++i)
        snprintf(out + i * 2, 3, "%02x", digest[i]);
    out[64] = '\0';
}

static void run_roundtrip(void)
{
#ifdef GP_RTOS_NATIVE_ADMISSION
    if (gp_native_recheck() != 0) exit(4);
#endif
    int encoded = gp_nc2_encode(job_input, job_size, job_encoded,
                                sizeof(job_encoded));
    int decoded = encoded < 0 ? -1 :
        gp_nc2_decode(job_encoded, (uint32_t)encoded, job_decoded,
                      sizeof(job_decoded));
    if (decoded != (int)job_size ||
        memcmp(job_input, job_decoded, job_size) != 0) {
        fputs("gp-rtos-service: roundtrip failed\n", stderr);
        exit(3);
    }
    char input_hash[65], encoded_hash[65], decoded_hash[65];
    digest_hex(job_input, job_size, input_hash);
    digest_hex(job_encoded, (size_t)encoded, encoded_hash);
    digest_hex(job_decoded, (size_t)decoded, decoded_hash);
#ifdef GP_RTOS_NATIVE_ADMISSION
    printf("{\"schema\":\"gp.rtos.admitted-nc2.result.v1\","
           "\"permitSha256\":\"%s\",\"encodedHex\":\"", gp_native_permit_hash());
    for (int i = 0; i < encoded; ++i) printf("%02x", job_encoded[i]);
    printf("\",");
    printf("\"nativeAdmissionVerified\":true,");
    printf("\"inputSha256\":\"%s\",\"encodedSha256\":\"%s\","
#else
    printf("{\"schema\":\"gp.rtos.nc2.result.v1\","
           "\"inputSha256\":\"%s\",\"encodedSha256\":\"%s\","
#endif
           "\"decodedSha256\":\"%s\",\"inputBytes\":%u,"
           "\"encodedBytes\":%d,\"roundtripValid\":true,"
           "\"readiness\":\"NOT_READY\",\"targetRtosReady\":false}\n",
           input_hash, encoded_hash, decoded_hash, job_size, encoded);
    fflush(stdout);
    exit(0);
}

void vApplicationGetIdleTaskMemory(StaticTask_t **tcb, StackType_t **stack,
                                   uint32_t *size)
{
    *tcb = &idle_tcb;
    *stack = idle_stack;
    *size = configMINIMAL_STACK_SIZE;
}

void vApplicationStackOverflowHook(TaskHandle_t task, char *name)
{
    (void)task;
    fprintf(stderr, "gp-rtos-service: stack overflow: %s\n", name);
    exit(2);
}

static void worker(void *ignored)
{
    (void)ignored;
    if (roundtrip) run_roundtrip();
    const uint8_t sample[] = "GP_RTOS NC2 host self-test; no mission data";
    uint8_t encoded[NC2_MAX_ENCODED(sizeof(sample))];
    uint8_t decoded[sizeof(sample)];
    int reported = 0;
    for (;;) {
        int n = gp_nc2_encode(sample, sizeof(sample), encoded, sizeof(encoded));
        int len = n < 0 ? -1 : gp_nc2_decode(encoded, (uint32_t)n,
                                             decoded, sizeof(decoded));
        if (len != (int)sizeof(sample) ||
            memcmp(sample, decoded, sizeof(sample)) != 0) {
            fputs("gp-rtos-service: codec self-test failed\n", stderr);
            exit(3);
        }
        if (!reported) {
            puts("{\"schema\":\"gp.rtos.mac.host-service.v1\","
                 "\"readiness\":\"NOT_READY\",\"mode\":\"idle-host-candidate\","
                 "\"codecSelfTest\":\"passed\",\"hubAdapter\":\"not_connected\","
                 "\"governedActions\":false,\"targetRtosReady\":false}");
            fflush(stdout);
            reported = 1;
        }
        if (once) exit(0);
        vTaskDelay(pdMS_TO_TICKS(60000));
    }
}

int main(int argc, char **argv)
{
#ifdef GP_RTOS_NATIVE_ADMISSION
    /* The admitted build has no diagnostic/ungated execution entry point. */
    if (argc != 2 || strcmp(argv[1], "--admitted-roundtrip") != 0) {
        fputs("native_admission_required\n", stderr);
        return 4;
    }
    roundtrip = 1;
#else
    if (argc != 2 ||
        (strcmp(argv[1], "--once") != 0 && strcmp(argv[1], "--service") != 0 &&
         strcmp(argv[1], "--roundtrip") != 0)) {
        fputs("usage: gp_rtos_service --once|--service|--roundtrip\n", stderr);
        return 2;
    }
    once = strcmp(argv[1], "--once") == 0;
    roundtrip = strcmp(argv[1], "--roundtrip") == 0;
#endif
    if (roundtrip) {
        size_t size = fread(job_input, 1, sizeof(job_input), stdin);
        if (ferror(stdin) || size == 0 || size > JOB_MAX_BYTES) {
            fputs("gp-rtos-service: input must contain 1..65536 bytes\n", stderr);
            return 2;
        }
        job_size = (uint32_t)size;
    }
#ifdef GP_RTOS_NATIVE_ADMISSION
    if (gp_native_claim(job_input, job_size) != 0) {
        fputs("native_admission_denied\n", stderr);
        return 4;
    }
#endif
    if (!xTaskCreateStatic(worker, "gp-host-idle",
                           configMINIMAL_STACK_SIZE * 2, NULL,
                           tskIDLE_PRIORITY + 1, worker_stack, &worker_tcb)) {
        fputs("gp-rtos-service: worker creation failed\n", stderr);
        return 3;
    }
    vTaskStartScheduler();
    fputs("gp-rtos-service: scheduler returned unexpectedly\n", stderr);
    return 3;
}
