/*
 * vxWorks_types.h — stub type definitions for Wind River VxWorks 7
 *
 * STRICT-HONESTY: These are structural stubs based on publicly documented
 * VxWorks 7 kernel API (Wind River VxWorks Kernel Programmer's Guide). They
 * allow the freestanding AtomBeam codec core to be compiled against a
 * VxWorks-shaped task/message-queue execution model WITHOUT a licensed Wind
 * River Workbench / VxWorks Source Build (VSB). No actual VxWorks kernel, no
 * real task scheduling, no Wind River runtime linkage.
 *
 * On a real VxWorks target these types are provided by:
 *   vxWorks.h, taskLib.h, msgQLib.h (Wind River VSB sysroot — not
 *   redistributable here; see ../../atombeam-codec-harness/vxworks/ for the
 *   real `wr-cc` DKM/RTP build templates that fail loudly without a licensed
 *   toolchain).
 *
 * DO NOT confuse a successful structural compile under these stubs with an
 * on-target VxWorks build, a DO-178C Level B qualified build, or an IEC 61508
 * SIL 3 assessed build. See PORT_NOTES.md for the full evidence boundary.
 */

#ifndef VXWORKS_TYPES_H
#define VXWORKS_TYPES_H

#ifdef VXWORKS_STUB_MODE

#include <stddef.h> /* size_t — the one freestanding header we allow */

/*
 * ── Primitive types ──────────────────────────────────────────────────────────
 * Matches the public VxWorks 7 kernel ABI naming (target-width agnostic here;
 * a real VSB pins these to the BSP's word size).
 */
typedef int             STATUS;
typedef int             BOOL;
typedef long             TASK_ID;
typedef int             _Vx_ticks_t;
typedef unsigned int    UINT;
typedef int             INT;

typedef struct msgQ_s  *MSG_Q_ID;
typedef struct sem_s   *SEM_ID;

/* Real VxWorks FUNCPTR takes ten long-word args (legacy taskSpawn ABI).
 * Modelled here with the same arity so call sites type-check identically. */
typedef long _Vx_usr_arg_t;
typedef void (*FUNCPTR)(_Vx_usr_arg_t, _Vx_usr_arg_t, _Vx_usr_arg_t, _Vx_usr_arg_t,
                        _Vx_usr_arg_t, _Vx_usr_arg_t, _Vx_usr_arg_t, _Vx_usr_arg_t,
                        _Vx_usr_arg_t, _Vx_usr_arg_t);

#define OK      (0)
#define ERROR   (-1)
#define TRUE    1
#define FALSE   0

#define NO_WAIT      0
#define WAIT_FOREVER (-1)

#define MSG_PRI_NORMAL 0
#define MSG_PRI_URGENT 1

#define SEM_Q_FIFO   0x0
#define SEM_EMPTY    0
#define SEM_FULL     1

#endif /* VXWORKS_STUB_MODE */
#endif /* VXWORKS_TYPES_H */
