/*
 * neutrino_types.h — stub type definitions for QNX Neutrino RTOS
 *
 * STRICT-HONESTY: These are structural stubs based on publicly documented
 * QNX Neutrino message-passing IPC (the QNX SDP `sys/neutrino.h` channel API:
 * ChannelCreate / MsgReceive / MsgReply / MsgSend). They allow the
 * freestanding AtomBeam codec core to be compiled against a QNX-shaped
 * message-passing execution model WITHOUT a licensed QNX Software
 * Development Platform (SDP) / `qcc` toolchain. No actual QNX microkernel, no
 * real channel/connection resolution, no QNX runtime linkage.
 *
 * On a real QNX target these types are provided by:
 *   sys/neutrino.h, sys/iofunc.h, sys/dispatch.h (QNX SDP install — not
 *   redistributable here).
 *
 * DO NOT confuse a successful structural compile under these stubs with an
 * on-target QNX build, an IEC 61508 SIL 3 / ISO 26262 ASIL D certified build
 * (QNX OS for Safety), or DO-178C qualification evidence. See PORT_NOTES.md
 * for the full evidence boundary.
 */

#ifndef NEUTRINO_TYPES_H
#define NEUTRINO_TYPES_H

#ifdef QNX_STUB_MODE

#include <stddef.h> /* size_t — the one freestanding header we allow */

typedef int      chid_t;   /* channel id, as returned by ChannelCreate */
typedef int      coid_t;   /* connection id, as returned by ConnectAttach */
typedef int      pid_t_stub;

struct _msg_info {
    unsigned pid;
    unsigned tid;
    int      scoid;
    int      coid;
    int      msglen;
    int      srcmsglen;
    int      dstmsglen;
};

#define EOK          0
#define _NTO_CHF_UNBLOCK   0x01
#define _NTO_CHF_DISCONNECT 0x02

#endif /* QNX_STUB_MODE */
#endif /* NEUTRINO_TYPES_H */
