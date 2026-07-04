/*
 * INTEGRITY.h — stub kernel API for Green Hills INTEGRITY-178C
 *
 * STRICT-HONESTY: Structural stubs only. The real INTEGRITY.h is part of
 * the GHS toolchain (not redistributable). These stubs compile correctly
 * but do nothing at runtime — they exist so that our harness layer can be
 * type-checked and structurally verified without GHS installed.
 *
 * API surface modelled on: Green Hills INTEGRITY-178C Kernel Reference Manual
 * (publicly disclosed API, not GHS proprietary implementation detail).
 */

#ifndef INTEGRITY_H
#define INTEGRITY_H

#ifdef INTEGRITY_STUB_MODE

#include "INTEGRITY_types.h"
#include <stddef.h>  /* size_t — the one freestanding header we allow */

#ifdef __cplusplus
extern "C" {
#endif

/*
 * ── Task identification ──────────────────────────────────────────────────────
 */

/**
 * Return a handle to the currently running Task.
 * On the real kernel this is a privileged call that returns the Task pointer
 * from the hardware TCB. In stub mode: always returns Success with a sentinel.
 */
static inline Error RunningTask(Task *task) {
    (void)task;
    return Success;
}

/**
 * Copy the name of a Task into a caller-supplied buffer.
 */
static inline Error GetTaskName(Task task, char *name, Value *length) {
    (void)task; (void)name; (void)length;
    return Success;
}

/*
 * ── Scheduling / event model ─────────────────────────────────────────────────
 * INTEGRITY uses a named-event model for intra-address-space signalling.
 * WaitForAnyEvent suspends the caller until at least one bit in *events fires.
 */

/**
 * Block until any of the specified event bits arrive.
 * *events is an in/out: caller sets the mask of bits to wait on; on return
 * the kernel writes the bits that actually fired.
 */
static inline Error WaitForAnyEvent(Value *events) {
    (void)events;
    return Success;
}

static inline Error WaitForAnyEventWithTimeout(Value *events, Time timeout) {
    (void)events; (void)timeout;
    return TimeoutExpired;   /* stub always times out immediately */
}

/**
 * Signal named events to a Task.
 */
static inline Error SetGHSNamedEvents(Task task, Value events) {
    (void)task; (void)events;
    return Success;
}

static inline Error ClearGHSNamedEvents(Task task, Value events) {
    (void)task; (void)events;
    return Success;
}

/*
 * ── Time ─────────────────────────────────────────────────────────────────────
 */

static inline Error CurrentTime(Time *t) {
    (void)t;
    return Success;
}

static inline Error Sleep(Time microseconds) {
    (void)microseconds;
    return Success;
}

static inline Error SleepUntil(Time absoluteMicroseconds) {
    (void)absoluteMicroseconds;
    return Success;
}

/*
 * ── Memory objects ───────────────────────────────────────────────────────────
 * INTEGRITY Memory Objects are the primitive for physically-contiguous,
 * permission-controlled memory shared between Address Spaces.
 */

static inline Error AllocateMemoryObject(Task owner, Value size, Object *obj) {
    (void)owner; (void)size; (void)obj;
    return Success;
}

static inline Error FreeMemoryObject(Object obj) {
    (void)obj;
    return Success;
}

static inline Error MapMemoryObject(Task task, Object obj,
                                    Address *virtAddr, Value permissions) {
    (void)task; (void)obj; (void)virtAddr; (void)permissions;
    return Success;
}

/*
 * ── I/O ──────────────────────────────────────────────────────────────────────
 * IOWrite to DebugDevice writes to the INTEGRITY debug console (UART/JTAG).
 * In stub mode we redirect to no-op (the harness uses printf from its
 * hosted driver, not this path).
 */

static inline Error IOWrite(IODevice dev, const char *buf,
                            Value length, Value *written) {
    (void)dev; (void)buf;
    if (written) *written = length;
    return Success;
}

static inline Error IORead(IODevice dev, char *buf,
                           Value length, Value *read_out) {
    (void)dev; (void)buf; (void)length;
    if (read_out) *read_out = 0;
    return Success;
}

/*
 * ── Connection (IPC) ─────────────────────────────────────────────────────────
 * Connections provide inter-address-space message passing.
 * Not used by the codec core but included for harness completeness.
 */

static inline Error CreateConnection(Task server, Value port,
                                     Connection *conn) {
    (void)server; (void)port; (void)conn;
    return Success;
}

static inline Error SendToConnection(Connection conn, const void *msg,
                                     Value length) {
    (void)conn; (void)msg; (void)length;
    return Success;
}

static inline Error ReceiveFromConnection(Connection conn, void *msg,
                                          Value length, Value *received) {
    (void)conn; (void)msg; (void)length;
    if (received) *received = 0;
    return Success;
}

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* INTEGRITY_STUB_MODE */
#endif /* INTEGRITY_H */
