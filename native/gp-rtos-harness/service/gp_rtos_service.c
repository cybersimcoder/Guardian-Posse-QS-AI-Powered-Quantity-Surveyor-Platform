/*
 * Mac host service candidate. Runs the vendored FreeRTOS POSIX scheduler with
 * one statically allocated worker. It has no listener, shell, action dispatch,
 * credential fallback, or Hub write path. Its NOT_READY report is deliberate.
 */
#include <FreeRTOS.h>
#include <task.h>
#include "gp_nc2.h"
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static StaticTask_t worker_tcb, idle_tcb;
static StackType_t worker_stack[configMINIMAL_STACK_SIZE * 2];
static StackType_t idle_stack[configMINIMAL_STACK_SIZE];
static int once = 0;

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
    if (argc != 2 ||
        (strcmp(argv[1], "--once") != 0 && strcmp(argv[1], "--service") != 0)) {
        fputs("usage: gp_rtos_service --once|--service\n", stderr);
        return 2;
    }
    once = strcmp(argv[1], "--once") == 0;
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
