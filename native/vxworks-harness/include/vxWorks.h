/*
 * vxWorks.h — stub kernel API for Wind River VxWorks 7 (taskLib / msgQLib)
 *
 * STRICT-HONESTY: Structural stubs only. The real vxWorks.h / taskLib.h /
 * msgQLib.h are part of a licensed Wind River VxWorks Source Build (VSB),
 * which is not present in this repository. These stubs compile correctly but
 * do nothing at runtime — they exist so the harness integration layer can be
 * type-checked and structurally verified with a hosted GCC toolchain.
 *
 * API surface modelled on: Wind River VxWorks 7 Kernel Programmer's Guide
 * (publicly disclosed API names/signatures, not Wind River proprietary
 * implementation).
 */

#ifndef VXWORKS_H
#define VXWORKS_H

#ifdef VXWORKS_STUB_MODE

#include "vxWorks_types.h"

#ifdef __cplusplus
extern "C" {
#endif

/*
 * ── Task management (taskLib) ────────────────────────────────────────────────
 */

/**
 * Spawn a new task. On the real kernel this creates a TCB, allocates a stack,
 * and enters the ready queue at `priority`. In stub mode: calls `entry`
 * synchronously on the caller's stack and returns a sentinel TASK_ID — there
 * is no real scheduler, no preemption, no separate stack.
 */
static inline TASK_ID taskSpawn(const char *name, int priority, int options,
                                 int stackSize, FUNCPTR entry,
                                 _Vx_usr_arg_t arg1, _Vx_usr_arg_t arg2,
                                 _Vx_usr_arg_t arg3, _Vx_usr_arg_t arg4,
                                 _Vx_usr_arg_t arg5, _Vx_usr_arg_t arg6,
                                 _Vx_usr_arg_t arg7, _Vx_usr_arg_t arg8,
                                 _Vx_usr_arg_t arg9, _Vx_usr_arg_t arg10) {
    (void)name; (void)priority; (void)options; (void)stackSize;
    if (entry != 0) {
        entry(arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9, arg10);
    }
    return (TASK_ID)1;
}

static inline STATUS taskDelay(int ticks) {
    (void)ticks;
    return OK;
}

static inline TASK_ID taskIdSelf(void) {
    return (TASK_ID)1;
}

static inline STATUS taskDelete(TASK_ID tid) {
    (void)tid;
    return OK;
}

/*
 * ── Message queues (msgQLib) ─────────────────────────────────────────────────
 * Used by the integration layer to hand encoded frames to a downstream
 * consumer task (e.g. the link-layer driver). The codec core itself never
 * touches these — only the harness's integration layer does.
 */

static inline MSG_Q_ID msgQCreate(int maxMsgs, int maxMsgLength, int options) {
    (void)maxMsgs; (void)maxMsgLength; (void)options;
    return (MSG_Q_ID)1;
}

static inline STATUS msgQDelete(MSG_Q_ID msgQId) {
    (void)msgQId;
    return OK;
}

static inline STATUS msgQSend(MSG_Q_ID msgQId, const char *buffer, UINT nBytes,
                              int timeout, int priority) {
    (void)msgQId; (void)buffer; (void)nBytes; (void)timeout; (void)priority;
    return OK;
}

static inline int msgQReceive(MSG_Q_ID msgQId, char *buffer, UINT maxNBytes,
                              int timeout) {
    (void)msgQId; (void)buffer; (void)timeout;
    return (int)maxNBytes;
}

/*
 * ── Binary semaphores (semLib) ───────────────────────────────────────────────
 * Included for harness completeness; the codec core is reentrant given
 * caller-owned buffers, so it does not require locking internally.
 */

static inline SEM_ID semBCreate(int options, int initialState) {
    (void)options; (void)initialState;
    return (SEM_ID)1;
}

static inline STATUS semTake(SEM_ID semId, int timeout) {
    (void)semId; (void)timeout;
    return OK;
}

static inline STATUS semGive(SEM_ID semId) {
    (void)semId;
    return OK;
}

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* VXWORKS_STUB_MODE */
#endif /* VXWORKS_H */
