/*
 * FreeRTOSConfig.h — GP-RTOS Native Governance Harness (static allocation)
 * Guardian Posse · FAM-GR GP-#629–#632
 *
 * Configures the FreeRTOS GCC/POSIX ("Linux simulator") port for the
 * Guardian Posse governance demo. STATIC allocation only — no kernel heap,
 * no dynamic task/queue creation. This is the preferred configuration for
 * deterministic field deployments.
 *
 * HONESTY: runs on the BUILD HOST via pthreads. NOT on-target, NOT WCET,
 * NOT certification. Values are chosen for simulator reliability, not
 * to represent any real MCU.
 */
#ifndef FREERTOS_CONFIG_H
#define FREERTOS_CONFIG_H

/* Scheduling */
#define configUSE_PREEMPTION                    1
#define configUSE_TIME_SLICING                  1
#define configUSE_PORT_OPTIMISED_TASK_SELECTION 0
#define configUSE_TICKLESS_IDLE                 0
#define configTICK_RATE_HZ                      ( 1000 )
#define configCPU_CLOCK_HZ                      ( 1000000000 )
#define configMAX_PRIORITIES                    ( 7 )
#define configIDLE_SHOULD_YIELD                 1

/* Static-only allocation.
 * No heap_*.c linked — any attempt to use dynamic allocation is a
 * compile-time or link-time error, catching it early. */
#define configSUPPORT_STATIC_ALLOCATION         1
#define configSUPPORT_DYNAMIC_ALLOCATION        0

/* Stack sizing.
 * POSIX port: task "stack depth" maps to a pthread stack. Signal handlers
 * and printf run on this stack; keep it generous on the simulator.
 * A 1024-word stack segfaults the POSIX port. */
#define configMINIMAL_STACK_SIZE                ( ( unsigned short ) 8192 )
#define configMAX_TASK_NAME_LEN                 ( 16 )
#define configSTACK_DEPTH_TYPE                  uint32_t

#define configUSE_16_BIT_TICKS                  0

/* No software timers (not needed for governance demo) */
#define configUSE_TIMERS                        0

/* Synchronisation */
#define configUSE_MUTEXES                       1
#define configUSE_RECURSIVE_MUTEXES             0
#define configUSE_COUNTING_SEMAPHORES           1
#define configQUEUE_REGISTRY_SIZE               4

/* Hooks — fail loudly on any stack/malloc fault */
#define configUSE_IDLE_HOOK                     0
#define configUSE_TICK_HOOK                     0
#define configUSE_MALLOC_FAILED_HOOK            0
#define configCHECK_FOR_STACK_OVERFLOW          2

/* Optional API */
#define INCLUDE_vTaskPrioritySet                1
#define INCLUDE_uxTaskPriorityGet               1
#define INCLUDE_vTaskDelete                     1
#define INCLUDE_vTaskSuspend                    1
#define INCLUDE_xTaskDelayUntil                 1
#define INCLUDE_vTaskDelay                      1
#define INCLUDE_xTaskGetSchedulerState          1
#define INCLUDE_xTaskGetCurrentTaskHandle       1

/* configASSERT MUST NOT call printf — kernel units compiled without stdio.
 * Trap in a tight loop so failures are visible in a debugger. */
#define configASSERT( x ) \
    do { if( ( x ) == 0 ) { for( ;; ) {} } } while( 0 )

/* Note: vApplicationGetIdleTaskMemory() must be defined in application code
 * (see demo/gp_rtos_demo.c). Do NOT declare it here — StaticTask_t is not
 * yet defined when FreeRTOSConfig.h is processed by the kernel. */

#endif /* FREERTOS_CONFIG_H */
