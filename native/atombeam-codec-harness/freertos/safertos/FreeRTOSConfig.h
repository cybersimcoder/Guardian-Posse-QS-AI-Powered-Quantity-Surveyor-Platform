/*
 * FreeRTOSConfig.h — SafeRTOS-SUBSET conformance configuration.
 *
 * WHY A SEPARATE CONFIG
 * ---------------------
 * This config is used ONLY to COMPILE-CHECK the SafeRTOS-safe reference
 * integration (demo/../safertos/telemetry_safertos.cpp). It deliberately turns
 * DYNAMIC allocation OFF and STATIC allocation ON, and sets INCLUDE_vTaskDelete
 * to 0. With dynamic allocation disabled the FreeRTOS headers compile OUT the
 * dynamic-CREATION family — xTaskCreate() / xQueueCreate() / xSemaphoreCreate*()
 * / xTimerCreate() / ... — so the integration source structurally CANNOT
 * reference one of those — the compiler itself enforces the no-dynamic-creation
 * rule, on top of the textual conformance scan (tools/safertos_conformance.py).
 *
 * HONEST SCOPE: this kernel version declares vTaskDelete() and
 * pvPortMalloc()/pvPortCalloc()/vPortFree() UNCONDITIONALLY — INCLUDE_vTaskDelete
 * only gates the .c IMPLEMENTATION in tasks.c (not the task.h declaration), and
 * portable.h has no config guard on the heap functions at all. Those four
 * tokens therefore compile clean under THIS config regardless of value; they are
 * excluded from the subset SOLELY by the allowlist scanner
 * (tools/safertos_conformance.py), never by the compiler. Verified by
 * tools/test_safertos_compile_check.py — do not claim compiler enforcement for
 * them without re-verifying against the in-repo kernel headers first.
 *
 * HONESTY / SCOPE (do not weaken — see ../README.md and README.md):
 *  - This is NOT SafeRTOS. SafeRTOS (WITTENSTEIN high integrity systems) is a
 *    commercially licensed, pre-certified kernel with a Design Assurance Pack; it
 *    cannot be built against or redistributed here, and nothing here is certified.
 *  - This config configures the in-repo FreeRTOS kernel headers to the
 *    static-only, no-task-deletion API subset that a SafeRTOS/DO-178C port would
 *    stay inside. It carries NO timing/WCET/footprint meaning and is not a target
 *    MCU configuration.
 */
#ifndef FREERTOS_CONFIG_H
#define FREERTOS_CONFIG_H

/* Scheduling */
#define configUSE_PREEMPTION                    1
#define configUSE_TIME_SLICING                  1
#define configUSE_PORT_OPTIMISED_TASK_SELECTION 0
#define configUSE_TICKLESS_IDLE                 0
#define configTICK_RATE_HZ                      ( 1000 )
#define configCPU_CLOCK_HZ                      ( 1000000000 ) /* nominal; host-simulated */
#define configMAX_PRIORITIES                    ( 7 )
#define configIDLE_SHOULD_YIELD                 1

/* Stacks. The POSIX port maps a task's stack depth (words) onto a pthread stack;
 * keep it generous on the host so a compile-check config never implies a target
 * footprint. There is NO heap: configTOTAL_HEAP_SIZE is intentionally absent. */
#define configMINIMAL_STACK_SIZE                ( ( unsigned short ) 8192 )
#define configMAX_TASK_NAME_LEN                 ( 16 )
#define configSTACK_DEPTH_TYPE                  uint32_t

#define configUSE_16_BIT_TICKS                  0

/* THE SafeRTOS-SUBSET CONSTRAINT: static allocation only, dynamic allocation off.
 * With dynamic OFF the kernel headers do not even declare the dynamic-CREATION
 * family (xTaskCreate / xQueueCreate / xSemaphoreCreate-family / xTimerCreate /
 * etc.), so the integration source cannot compile if it uses one. HONEST SCOPE:
 * pvPortMalloc/pvPortCalloc/vPortFree are declared UNCONDITIONALLY by this
 * kernel (no config guard in portable.h) and compile clean regardless of this
 * setting -- see the detailed note above and tools/test_safertos_compile_check.py. */
#define configSUPPORT_STATIC_ALLOCATION         1
#define configSUPPORT_DYNAMIC_ALLOCATION        0

/* Synchronisation primitives (static-capable variants only are used). */
#define configUSE_MUTEXES                       1
#define configUSE_RECURSIVE_MUTEXES             0
#define configUSE_COUNTING_SEMAPHORES           1
#define configQUEUE_REGISTRY_SIZE               0

/* Software timers OFF: the timer service task would require a dynamic queue in a
 * dynamic build and adds surface outside the minimal subset. */
#define configUSE_TIMERS                        0

/* Hooks. No malloc-failed hook — there is no dynamic allocation to fail. Stack
 * overflow checking stays on and traps loudly. */
#define configUSE_IDLE_HOOK                     0
#define configUSE_TICK_HOOK                     0
#define configUSE_MALLOC_FAILED_HOOK            0
#define configCHECK_FOR_STACK_OVERFLOW          2

/* Optional API. vTaskDelete is DENIED (SafeRTOS-subset forbids task deletion);
 * the integration ends a finished task with vTaskSuspend instead. NOTE: this
 * macro gates only the .c IMPLEMENTATION in tasks.c, not the task.h
 * declaration (which is unconditional in this kernel) — the compile-check does
 * NOT exclude vTaskDelete; the allowlist scanner is the sole enforcement. */
#define INCLUDE_vTaskPrioritySet                0
#define INCLUDE_uxTaskPriorityGet               0
#define INCLUDE_vTaskDelete                     0
#define INCLUDE_vTaskSuspend                    1
#define INCLUDE_xTaskDelayUntil                 1
#define INCLUDE_vTaskDelay                      1
#define INCLUDE_xTaskGetSchedulerState          1
#define INCLUDE_xTaskGetCurrentTaskHandle       1

/* configASSERT MUST NOT call printf here (kernel units compile without <stdio.h>).
 * Trap in a tight loop instead. */
#define configASSERT( x ) do { if( ( x ) == 0 ) { for( ;; ) {} } } while( 0 )

#endif /* FREERTOS_CONFIG_H */
