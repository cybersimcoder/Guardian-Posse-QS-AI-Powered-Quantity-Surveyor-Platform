/*
 * FreeRTOSConfig.h — configuration for the AtomBeam reference-codec telemetry testbed
 * running under the FreeRTOS GCC/POSIX ("Linux simulator") port.
 *
 * HONESTY / SCOPE: this configures the real FreeRTOS scheduler, but the POSIX port
 * runs it on the BUILD HOST via pthreads. It is NOT a target MCU configuration and
 * carries NO timing/WCET/footprint meaning. Values below are chosen so the demo runs
 * reliably on the host simulator, not to represent any real device.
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

/* Stacks / heap.
 * The POSIX port maps a task's stack depth (words) onto a pthread stack. Signal
 * handlers and printf run on that pthread stack, so keep the minimal size generous
 * on the host simulator — a small stack segfaults the simulator, not the target. */
#define configMINIMAL_STACK_SIZE                ( ( unsigned short ) 8192 )
#define configTOTAL_HEAP_SIZE                   ( ( size_t ) ( 4 * 1024 * 1024 ) )
#define configMAX_TASK_NAME_LEN                 ( 16 )
#define configSTACK_DEPTH_TYPE                  uint32_t

#define configUSE_16_BIT_TICKS                  0
#define configSUPPORT_STATIC_ALLOCATION         0
#define configSUPPORT_DYNAMIC_ALLOCATION        1

/* Synchronisation primitives */
#define configUSE_MUTEXES                       1
#define configUSE_RECURSIVE_MUTEXES             1
#define configUSE_COUNTING_SEMAPHORES           1
#define configQUEUE_REGISTRY_SIZE               8

/* Software timers */
#define configUSE_TIMERS                        1
#define configTIMER_TASK_PRIORITY               ( configMAX_PRIORITIES - 1 )
#define configTIMER_QUEUE_LENGTH                16
#define configTIMER_TASK_STACK_DEPTH            ( configMINIMAL_STACK_SIZE * 2 )

/* Hooks — enabled so the demo fails LOUDLY on malloc/stack faults rather than
 * silently continuing (a skipped fault must never read as a pass). */
#define configUSE_IDLE_HOOK                     0
#define configUSE_TICK_HOOK                     0
#define configUSE_MALLOC_FAILED_HOOK            1
#define configCHECK_FOR_STACK_OVERFLOW          2

/* Optional API used by the demonstrator */
#define INCLUDE_vTaskPrioritySet                1
#define INCLUDE_uxTaskPriorityGet               1
#define INCLUDE_vTaskDelete                     1
#define INCLUDE_vTaskSuspend                    1
#define INCLUDE_xTaskDelayUntil                 1
#define INCLUDE_vTaskDelay                      1
#define INCLUDE_xTaskGetSchedulerState          1
#define INCLUDE_xTaskGetCurrentTaskHandle       1

/* configASSERT MUST NOT call printf here: heap_4.c and other kernel units are
 * compiled without <stdio.h>, so an implicit printf breaks the strict build. Trap
 * in a tight loop instead. */
#define configASSERT( x ) do { if( ( x ) == 0 ) { for( ;; ) {} } } while( 0 )

#endif /* FREERTOS_CONFIG_H */
