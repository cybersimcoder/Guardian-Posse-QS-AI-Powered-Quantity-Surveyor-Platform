/*
 * neutrino.h — stub message-passing API for QNX Neutrino
 *
 * STRICT-HONESTY: Structural stubs only. The real sys/neutrino.h is part of
 * the QNX Software Development Platform (SDP), which is not present in this
 * repository. These stubs compile correctly but do nothing at runtime — a
 * single in-process call/reply pair simulates the round trip so the harness
 * integration layer can be type-checked and structurally verified with a
 * hosted GCC toolchain.
 *
 * API surface modelled on: QNX Neutrino RTOS System Architecture / QNX SDP
 * documentation for ChannelCreate / MsgReceive / MsgReply / MsgSend
 * (publicly disclosed API names/signatures, not QNX proprietary
 * microkernel implementation).
 */

#ifndef NEUTRINO_H
#define NEUTRINO_H

#ifdef QNX_STUB_MODE

#include "neutrino_types.h"
#include <cstring>

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Create a message-passing channel. On the real microkernel this registers a
 * kernel object other processes/threads can connect to. In stub mode:
 * returns a sentinel channel id; no kernel object exists.
 */
static inline chid_t ChannelCreate(unsigned flags) {
    (void)flags;
    return 1;
}

static inline int ChannelDestroy(chid_t chid) {
    (void)chid;
    return EOK;
}

/**
 * Attach to a channel from within the same process (loopback), returning a
 * connection id usable with MsgSend. In stub mode: returns a sentinel coid.
 */
static inline coid_t ConnectAttach(unsigned nd, pid_t_stub pid, chid_t chid,
                                    unsigned index, int flags) {
    (void)nd; (void)pid; (void)chid; (void)index; (void)flags;
    return 1;
}

static inline int ConnectDetach(coid_t coid) {
    (void)coid;
    return EOK;
}

/*
 * ── Stub in-process transport ─────────────────────────────────────────────────
 * A real QNX MsgSend blocks the sender until the receiver calls MsgReply; the
 * kernel copies bytes directly between address spaces (no intermediate
 * buffer). Stub mode simulates that hand-off with a single static buffer
 * since there is no second thread/process here — it exists purely so the
 * call sites (byte counts, pointer types, return codes) type-check against
 * the real API shape.
 */
static unsigned char s_stub_channel_buf[4096];
static int           s_stub_channel_len = 0;

/**
 * Send a message and block for the reply. In stub mode: copies `smsg` into
 * an internal buffer (the "channel"), and the harness's own MsgReceive/
 * MsgReply calls (invoked synchronously by the same call, mirroring a
 * single-threaded loopback) resolve it before returning.
 */
static inline int MsgSend(coid_t coid, const void *smsg, size_t sbytes,
                          void *rmsg, size_t rbytes) {
    (void)coid;
    if (sbytes > sizeof(s_stub_channel_buf)) return -1;
    std::memcpy(s_stub_channel_buf, smsg, sbytes);
    s_stub_channel_len = static_cast<int>(sbytes);
    /* In the real kernel, the receiver thread runs here and calls MsgReply.
     * Stub mode has no separate receiver thread; the harness driver calls
     * MsgReceive/MsgReply explicitly around this call (see
     * ab_qnx_harness.cpp) so the round trip still exercises the real
     * call/reply/receive sequence, just not concurrently. */
    size_t n = rbytes < static_cast<size_t>(s_stub_channel_len)
                   ? rbytes : static_cast<size_t>(s_stub_channel_len);
    std::memcpy(rmsg, s_stub_channel_buf, n);
    return static_cast<int>(n);
}

/**
 * Block waiting for a message on `chid`. In stub mode: returns whatever is
 * currently in the stub channel buffer (set by the most recent MsgSend).
 */
static inline int MsgReceive(chid_t chid, void *msg, size_t byte,
                             _msg_info *info) {
    (void)chid;
    if (info) { info->pid = 0; info->tid = 0; info->scoid = 1; info->coid = 1;
                info->msglen = s_stub_channel_len; info->srcmsglen = s_stub_channel_len;
                info->dstmsglen = s_stub_channel_len; }
    size_t n = byte < static_cast<size_t>(s_stub_channel_len)
                   ? byte : static_cast<size_t>(s_stub_channel_len);
    std::memcpy(msg, s_stub_channel_buf, n);
    return static_cast<int>(n);
}

/**
 * Reply to a message previously received via MsgReceive. In stub mode:
 * overwrites the stub channel buffer so the blocked MsgSend "sees" the
 * reply.
 */
static inline int MsgReply(int rcvid, long status, const void *msg,
                           size_t size) {
    (void)rcvid; (void)status;
    if (size > sizeof(s_stub_channel_buf)) return -1;
    std::memcpy(s_stub_channel_buf, msg, size);
    s_stub_channel_len = static_cast<int>(size);
    return EOK;
}

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* QNX_STUB_MODE */
#endif /* NEUTRINO_H */
