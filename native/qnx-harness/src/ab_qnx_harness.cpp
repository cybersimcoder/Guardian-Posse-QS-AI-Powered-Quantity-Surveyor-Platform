/*
 * ab_qnx_harness.cpp — AtomBeam codec harness for QNX Neutrino
 *
 * Shows the freestanding AbCodec core running inside a QNX Neutrino
 * message-passing execution model. `abcodecChannelLoop` is the integration
 * boundary: everything above uses QNX kernel calls (ChannelCreate,
 * MsgReceive/MsgReply/MsgSend); everything below calls the verified
 * freestanding core unmodified.
 *
 * BUILD MODES
 * ───────────
 *  -DQNX_STUB_MODE   Structural compile + run check with GCC.
 *                    Stub Neutrino headers in include/ replace the real QNX
 *                    SDP headers so the harness type-checks and links
 *                    without a licensed `qcc` toolchain.
 *
 *  (no flag)         Real QNX SDP build: would target `qcc` against a real
 *                    QNX Neutrino image. Not scaffolded in this repo — there
 *                    is no QNX SDP license or target BSP here (unlike
 *                    VxWorks, which has real `wr-cc` DKM/RTP templates in
 *                    ../atombeam-codec-harness/vxworks/).
 *
 * STRICT-HONESTY
 * ──────────────
 * A successful structural compile proves the INTEGRATION LAYER compiles
 * correctly against the correct abcodec API under a QNX-shaped
 * message-passing model. It does NOT:
 *   - Run under a real QNX Neutrino microkernel or on real target hardware
 *   - Use QNX's actual IPC transport (the stub simulates one loopback
 *     call/reply pair with a static buffer, not the kernel's zero-copy path)
 *   - Satisfy any certification requirement (QNX OS for Safety IEC 61508
 *     SIL 3 / ISO 26262 ASIL D is QNX's OWN kernel certification, not
 *     AtomBeam's)
 *   - Prove timing (WCET) or footprint on target hardware
 *   - Replace a `qcc`/QNX SDP build required for a real port
 *
 * See PORT_NOTES.md for the full evidence boundary.
 */

#include "neutrino.h"
#include "abcodec/abcodec.hpp"

#ifdef QNX_STUB_MODE
#  include <cstdio>
#  include <cstring>
#  define LOG(fmt, ...) std::printf("[AB-QNX] " fmt "\n", ##__VA_ARGS__)
#else
#  define LOG(fmt, ...) /* suppress — use slogf() in production */
#endif

/*
 * ── Demo CRTA key ─────────────────────────────────────────────────────────────
 * Non-FIPS demonstration key — same byte values as the INTEGRITY-178C and
 * VxWorks harnesses, so results are directly comparable across ports.
 * In production this is delivered via an out-of-band provisioning channel;
 * it is NOT compiled into the image.
 */
static const uint8_t kDemoKey[] = {
    0xA1, 0xB2, 0xC3, 0xD4, 0xE5, 0xF6, 0x07, 0x18,
    0x29, 0x3A, 0x4B, 0x5C, 0x6D, 0x7E, 0x8F, 0x90,
};

/*
 * ── Industrial telemetry codebook (structural sample) ────────────────────────
 * Field-name patterns representative of an IACS/DoD industrial control
 * telemetry stream — the vertical this QNX port targets (QNX is widely used
 * in industrial control and medical device systems).
 */
static const uint8_t P00[] = {'"', 'n', 'o', 'd', 'e', 'I', 'd', '"', ':'};
static const uint8_t P01[] = {'"', 't', 's', '"', ':'};
static const uint8_t P02[] = {'"', 'v', 'a', 'l', 'u', 'e', '"', ':'};
static const uint8_t P03[] = {'"', 'u', 'n', 'i', 't', '"', ':', '"', 'k', 'W', '"'};
static const uint8_t P04[] = {'"', 's', 't', 'a', 't', 'u', 's', '"', ':', '"', 'O', 'K', '"'};
static const uint8_t P05[] = {'"', 's', 't', 'a', 't', 'u', 's', '"', ':', '"', 'A', 'L', 'A', 'R', 'M', '"'};
static const uint8_t P06[] = {'"', 'q', 'u', 'a', 'l', 'i', 't', 'y', '"', ':'};
static const uint8_t P07[] = {'"', 's', 'e', 'q', '"', ':'};
static const uint8_t P08[] = {',', '"', 'c', 'h', 'e', 'c', 'k', 's', 'u', 'm', '"', ':'};
static const uint8_t P09[] = {'\r', '\n'};

static const abcodec::CodebookEntry kIndustrialEntries[] = {
    {P00, sizeof P00}, {P01, sizeof P01}, {P02, sizeof P02}, {P03, sizeof P03},
    {P04, sizeof P04}, {P05, sizeof P05}, {P06, sizeof P06}, {P07, sizeof P07},
    {P08, sizeof P08}, {P09, sizeof P09},
};

static const abcodec::Codebook kCodebook{
    kIndustrialEntries,
    static_cast<uint16_t>(sizeof kIndustrialEntries / sizeof kIndustrialEntries[0]),
    abcodec::kCodebookVersion,
};

/*
 * ── Static buffers (no heap allocation after init) ───────────────────────────
 */
static constexpr size_t kMaxInputBytes = 512;
static constexpr size_t kMaxFrameBytes =
    abcodec::frameBound(kMaxInputBytes) + /* conservative overhead */ 64;

static uint8_t s_input_buf [kMaxInputBytes];
static uint8_t s_frame_buf [kMaxFrameBytes];
static uint8_t s_decode_buf[kMaxInputBytes];
static uint8_t s_msg_buf   [kMaxFrameBytes];

/*
 * ── Shared verification state ────────────────────────────────────────────────
 */
struct VerifyState {
    uint32_t frames_encoded;
    uint32_t frames_decoded;
    uint32_t round_trip_ok;
    uint32_t encode_errors;
    uint32_t decode_errors;
    int      last_status;
};
static VerifyState s_state = {0, 0, 0, 0, 0, EOK};

/*
 * One encode → MsgSend → (server-side) MsgReceive → decode → MsgReply →
 * round-trip verification cycle. In stub mode this all happens in one
 * thread via the loopback buffer in neutrino.h; the call sequence and
 * types match the real QNX resource-manager pattern.
 */
static void run_codec_cycle(coid_t coid, chid_t chid, const uint8_t *input,
                            size_t input_len) {
    size_t frame_len = 0;
    abcodec::Status enc_st =
        abcodec::encodeFrame(
            input, input_len,
            s_frame_buf, kMaxFrameBytes, &frame_len,
            kCodebook,
            kDemoKey, sizeof kDemoKey);

    if (enc_st != abcodec::Status::Ok) {
        LOG("encodeFrame error: %s (input_len=%zu)", abcodec::statusName(enc_st), input_len);
        s_state.encode_errors++;
        s_state.last_status = -1;
        return;
    }
    s_state.frames_encoded++;

    /* Client side: send the encoded frame and block for a reply. */
    int sent = MsgSend(coid, s_frame_buf, frame_len, s_msg_buf, kMaxFrameBytes);
    if (sent < 0) {
        LOG("MsgSend failed (frame_len=%zu)", frame_len);
        s_state.last_status = -1;
        return;
    }

    /* Server side (same thread in stub mode): receive, decode, reply. */
    _msg_info info{};
    int received = MsgReceive(chid, s_msg_buf, kMaxFrameBytes, &info);
    if (received <= 0) {
        LOG("MsgReceive failed (rc=%d)", received);
        s_state.last_status = -1;
        return;
    }

    size_t decoded_len = 0;
    abcodec::Status dec_st =
        abcodec::decodeFrame(
            s_msg_buf, static_cast<size_t>(received),
            s_decode_buf, kMaxInputBytes, &decoded_len,
            kCodebook,
            kDemoKey, sizeof kDemoKey);

    if (dec_st != abcodec::Status::Ok) {
        LOG("decodeFrame error: %s", abcodec::statusName(dec_st));
        s_state.decode_errors++;
        s_state.last_status = -1;
        MsgReply(1, -1, s_decode_buf, 0);
        return;
    }
    s_state.frames_decoded++;

    MsgReply(1, EOK, s_decode_buf, decoded_len);

    if (decoded_len == input_len &&
        std::memcmp(s_decode_buf, input, input_len) == 0) {
        s_state.round_trip_ok++;
    } else {
        LOG("ROUND-TRIP MISMATCH (frame #%u)", s_state.frames_encoded);
        s_state.last_status = -1;
    }
}

/*
 * ── Synthetic industrial telemetry test frames ───────────────────────────────
 */
static const char kNodeFrame0[] =
    "{\"nodeId\":\"PLC-04\",\"ts\":1751990400,\"value\":412.6,\"unit\":\"kW\","
    "\"status\":\"OK\",\"quality\":0.99,\"seq\":1,\"checksum\":\"a1b2c3d4\"}";

static const char kNodeFrame1[] =
    "{\"nodeId\":\"PLC-04\",\"ts\":1751990401,\"value\":418.2,\"unit\":\"kW\","
    "\"status\":\"OK\",\"quality\":0.98,\"seq\":2,\"checksum\":\"b2c3d4e5\"}";

static const char kNodeFrame2[] =
    "{\"nodeId\":\"PLC-04\",\"ts\":1751990402,\"value\":905.1,\"unit\":\"kW\","
    "\"status\":\"ALARM\",\"quality\":0.91,\"seq\":3,\"checksum\":\"c3d4e5f6\"}";

/*
 * ── QNX channel loop (integration boundary) ──────────────────────────────────
 *
 * In a real QNX deployment this pattern backs a resource manager thread:
 * ChannelCreate registers the endpoint, a client thread ConnectAttach'es to
 * it, and the codec runs on the server side of MsgReceive/MsgReply. Signature
 * matches the shape a QNX `pthread_create` entry would use.
 */
#ifdef __cplusplus
extern "C" {
#endif

void abcodecChannelLoop(void) {
    LOG("QNX channel loop started (%zu codebook entries)", (size_t)kCodebook.count);

    chid_t chid = ChannelCreate(0);
    coid_t coid = ConnectAttach(0, 0, chid, 0, 0);

    uint16_t bad_idx = 0;
    if (!abcodec::codebookValid(kCodebook, &bad_idx)) {
        LOG("Codebook invalid at entry %u — aborting", (unsigned)bad_idx);
        s_state.last_status = -1;
        ConnectDetach(coid);
        ChannelDestroy(chid);
        return;
    }

    struct { const char *data; size_t len; } frames[] = {
        { kNodeFrame0, sizeof(kNodeFrame0) - 1 },
        { kNodeFrame1, sizeof(kNodeFrame1) - 1 },
        { kNodeFrame2, sizeof(kNodeFrame2) - 1 },
    };

    for (size_t i = 0; i < sizeof(frames) / sizeof(frames[0]); ++i) {
        if (frames[i].len <= kMaxInputBytes) {
            std::memcpy(s_input_buf, frames[i].data, frames[i].len);
            run_codec_cycle(coid, chid, s_input_buf, frames[i].len);
        }
    }

    LOG("encoded=%u decoded=%u round_trip_ok=%u enc_err=%u dec_err=%u",
        s_state.frames_encoded, s_state.frames_decoded, s_state.round_trip_ok,
        s_state.encode_errors, s_state.decode_errors);

    ConnectDetach(coid);
    ChannelDestroy(chid);
}

#ifdef __cplusplus
} /* extern "C" */
#endif

/*
 * ── Structural compile + run driver (stub mode only) ─────────────────────────
 */
#ifdef QNX_STUB_MODE
int main(void) {
    std::puts("=== AtomBeam QNX Neutrino structural compile + run check ===");
    std::puts("    Stub mode: no real QNX Neutrino microkernel or SDP present.");
    std::puts("    Codec core + QNX channel/message-passing harness compiled and linked.\n");

    abcodecChannelLoop();

    bool ok = (s_state.frames_encoded > 0) &&
              (s_state.round_trip_ok == s_state.frames_encoded) &&
              (s_state.encode_errors == 0) &&
              (s_state.decode_errors == 0) &&
              (s_state.last_status == EOK);

    std::printf(
        "\nResult: encoded=%u round_trip_ok=%u enc_err=%u dec_err=%u\n",
        s_state.frames_encoded, s_state.round_trip_ok,
        s_state.encode_errors, s_state.decode_errors);

    std::puts(ok
        ? "PASS — structural compile + industrial-telemetry round-trip OK (stub mode)"
        : "FAIL — see log above");
    return ok ? 0 : 1;
}
#endif /* QNX_STUB_MODE */
