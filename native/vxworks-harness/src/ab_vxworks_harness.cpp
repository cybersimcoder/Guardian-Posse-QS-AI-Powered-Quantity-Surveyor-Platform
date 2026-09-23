/*
 * ab_vxworks_harness.cpp — AtomBeam codec harness for VxWorks 7
 *
 * Shows the freestanding AbCodec core running inside a VxWorks task/message-
 * queue execution model. `abcodecTaskEntry` is the integration boundary:
 * everything above uses VxWorks kernel calls (taskSpawn, msgQSend/Receive);
 * everything below calls the verified freestanding core unmodified.
 *
 * BUILD MODES
 * ───────────
 *  -DVXWORKS_STUB_MODE   Structural compile + run check with GCC.
 *                        Stub VxWorks headers in include/ replace the real
 *                        Wind River VSB headers so the harness type-checks
 *                        and links without a licensed Workbench install.
 *
 *  (no flag)             Real Wind River build: see
 *                        ../atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile,
 *                        which target a real VxWorks Source Build via `wr-cc`
 *                        and fail loudly if WIND_BASE is unset.
 *
 * STRICT-HONESTY
 * ──────────────
 * A successful structural compile proves the INTEGRATION LAYER compiles
 * correctly against the correct abcodec API under a VxWorks-shaped task and
 * message-queue model. It does NOT:
 *   - Run under a real VxWorks 7 kernel or on real target hardware
 *   - Satisfy DO-178C Level B tool qualification requirements
 *   - Satisfy IEC 61508 SIL 3 assessment requirements
 *   - Prove timing (WCET) or stack behaviour on target hardware
 *   - Replace a Wind River-toolchain build required for certification
 *
 * See PORT_NOTES.md for the full evidence boundary.
 */

#include "vxWorks.h"
#include "abcodec/abcodec.hpp"

#ifdef VXWORKS_STUB_MODE
#  include <cstdio>
#  include <cstring>
#  define LOG(fmt, ...) std::printf("[AB-VXWORKS] " fmt "\n", ##__VA_ARGS__)
#else
#  define LOG(fmt, ...) /* suppress — use a real logging device in production */
#endif

/*
 * ── Demo CRTA key ─────────────────────────────────────────────────────────────
 * Non-FIPS demonstration key — same byte values as the INTEGRITY-178C and
 * reference harnesses, so results are directly comparable across ports.
 * In production this is delivered via a secure-boot provisioned key store;
 * it is NOT compiled into the image.
 */
static const uint8_t kDemoKey[] = {
    0xA1, 0xB2, 0xC3, 0xD4, 0xE5, 0xF6, 0x07, 0x18,
    0x29, 0x3A, 0x4B, 0x5C, 0x6D, 0x7E, 0x8F, 0x90,
};

/*
 * ── Drone telemetry codebook (structural sample) ─────────────────────────────
 * MAVLink-shaped telemetry field-name patterns, matching the drones vertical
 * this VxWorks port targets. In a customer deployment this is replaced by
 * the provisioned reference telemetry codebook.
 */
static const uint8_t P00[] = {'"', 's', 'y', 's', 'I', 'd', '"', ':'};
static const uint8_t P01[] = {'"', 'l', 'a', 't', '"', ':'};
static const uint8_t P02[] = {'"', 'l', 'o', 'n', '"', ':'};
static const uint8_t P03[] = {'"', 'a', 'l', 't', 'M', '"', ':'};
static const uint8_t P04[] = {'"', 'h', 'e', 'a', 'd', 'i', 'n', 'g', 'D', 'e', 'g', '"', ':'};
static const uint8_t P05[] = {'"', 'g', 'r', 'o', 'u', 'n', 'd', 'S', 'p', 'd', 'M', 'p', 's', '"', ':'};
static const uint8_t P06[] = {'"', 'b', 'a', 't', 't', 'e', 'r', 'y', 'P', 'c', 't', '"', ':'};
static const uint8_t P07[] = {'"', 'm', 'o', 'd', 'e', '"', ':', '"', 'A', 'U', 'T', 'O', '"'};
static const uint8_t P08[] = {'"', 'm', 'o', 'd', 'e', '"', ':', '"', 'R', 'T', 'L', '"'};
static const uint8_t P09[] = {'"', 'a', 'r', 'm', 'e', 'd', '"', ':'};
static const uint8_t P10[] = {'\r', '\n'};

static const abcodec::CodebookEntry kDroneEntries[] = {
    {P00, sizeof P00}, {P01, sizeof P01}, {P02, sizeof P02}, {P03, sizeof P03},
    {P04, sizeof P04}, {P05, sizeof P05}, {P06, sizeof P06}, {P07, sizeof P07},
    {P08, sizeof P08}, {P09, sizeof P09}, {P10, sizeof P10},
};

static const abcodec::Codebook kCodebook{
    kDroneEntries,
    static_cast<uint16_t>(sizeof kDroneEntries / sizeof kDroneEntries[0]),
    abcodec::kCodebookVersion,
};

/*
 * ── Static buffers (no heap allocation after init) ───────────────────────────
 * DO-178C, IEC 61508, and IACS UR E22 all expect that safety/quality-relevant
 * software does not allocate memory dynamically at runtime. All buffers are
 * statically declared. In a real VxWorks deployment these would be placed in
 * the task's own static data section (DKM) or RTP heap-free region.
 */
static constexpr size_t kMaxInputBytes = 512;
static constexpr size_t kMaxFrameBytes =
    abcodec::frameBound(kMaxInputBytes) + /* conservative overhead */ 64;

static uint8_t s_input_buf [kMaxInputBytes];
static uint8_t s_frame_buf [kMaxFrameBytes];
static uint8_t s_decode_buf[kMaxInputBytes];

/*
 * ── Shared verification state ────────────────────────────────────────────────
 */
struct VerifyState {
    uint32_t frames_encoded;
    uint32_t frames_decoded;
    uint32_t round_trip_ok;
    uint32_t encode_errors;
    uint32_t decode_errors;
    STATUS   last_status;
};
static VerifyState s_state = {0, 0, 0, 0, 0, OK};

/* Downstream "link layer" message queue — in a real port the consumer task
 * would drain this and hand frames to the radio driver. Stub msgQSend is a
 * no-op; here it just proves the integration layer type-checks against the
 * real msgQLib API surface. */
static MSG_Q_ID s_linkQ = 0;

static void run_codec_cycle(const uint8_t *input, size_t input_len) {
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
        s_state.last_status = ERROR;
        return;
    }
    s_state.frames_encoded++;

    /* Hand the frame to the downstream link-layer task (stub: no-op). */
    msgQSend(s_linkQ, reinterpret_cast<const char*>(s_frame_buf),
             static_cast<UINT>(frame_len), NO_WAIT, MSG_PRI_NORMAL);

    size_t decoded_len = 0;
    abcodec::Status dec_st =
        abcodec::decodeFrame(
            s_frame_buf, frame_len,
            s_decode_buf, kMaxInputBytes, &decoded_len,
            kCodebook,
            kDemoKey, sizeof kDemoKey);

    if (dec_st != abcodec::Status::Ok) {
        LOG("decodeFrame error: %s", abcodec::statusName(dec_st));
        s_state.decode_errors++;
        s_state.last_status = ERROR;
        return;
    }
    s_state.frames_decoded++;

    if (decoded_len == input_len &&
        std::memcmp(s_decode_buf, input, input_len) == 0) {
        s_state.round_trip_ok++;
    } else {
        LOG("ROUND-TRIP MISMATCH (frame #%u)", s_state.frames_encoded);
        s_state.last_status = ERROR;
    }
}

/*
 * ── Synthetic telemetry test frames ──────────────────────────────────────────
 * Representative drone telemetry payloads. In production these arrive from
 * the flight controller's telemetry stream; the codec core is unmodified
 * regardless of source.
 */
static const char kTelemetryFrame0[] =
    "{\"sysId\":7,\"lat\":41.23456,\"lon\":-66.78901,\"altM\":152.3,"
    "\"headingDeg\":135,\"groundSpdMps\":12.4,\"batteryPct\":87,"
    "\"mode\":\"AUTO\",\"armed\":true}";

static const char kTelemetryFrame1[] =
    "{\"sysId\":7,\"lat\":41.23890,\"lon\":-66.77654,\"altM\":148.9,"
    "\"headingDeg\":220,\"groundSpdMps\":10.1,\"batteryPct\":83,"
    "\"mode\":\"AUTO\",\"armed\":true}";

static const char kTelemetryFrame2[] =
    "{\"sysId\":7,\"lat\":41.20001,\"lon\":-66.80003,\"altM\":0.0,"
    "\"headingDeg\":0,\"groundSpdMps\":0.00,\"batteryPct\":81,"
    "\"mode\":\"RTL\",\"armed\":false}";

/*
 * ── VxWorks task entry point ──────────────────────────────────────────────────
 *
 * In a real VxWorks deployment this symbol is passed to `taskSpawn` from the
 * board's application startup routine (usrAppInit or an RTP's main). Signature
 * matches the ten-argument legacy `FUNCPTR` taskSpawn ABI.
 *
 * Execution model:
 *   1. VxWorks kernel schedules this task after taskSpawn returns.
 *   2. Codebook validation (one-time; static data, no allocation).
 *   3. Process test frames (production: read from a msgQ fed by the flight
 *      controller UART/CAN driver).
 *   4. Report summary counters and exit (stub) / block forever (target).
 */
#ifdef __cplusplus
extern "C" {
#endif

void abcodecTaskEntry(_Vx_usr_arg_t a1, _Vx_usr_arg_t a2, _Vx_usr_arg_t a3,
                      _Vx_usr_arg_t a4, _Vx_usr_arg_t a5, _Vx_usr_arg_t a6,
                      _Vx_usr_arg_t a7, _Vx_usr_arg_t a8, _Vx_usr_arg_t a9,
                      _Vx_usr_arg_t a10) {
    (void)a1; (void)a2; (void)a3; (void)a4; (void)a5;
    (void)a6; (void)a7; (void)a8; (void)a9; (void)a10;

    LOG("VxWorks task started (%zu codebook entries)", (size_t)kCodebook.count);

    s_linkQ = msgQCreate(/*maxMsgs=*/8, (int)kMaxFrameBytes, SEM_Q_FIFO);

    uint16_t bad_idx = 0;
    if (!abcodec::codebookValid(kCodebook, &bad_idx)) {
        LOG("Codebook invalid at entry %u — aborting", (unsigned)bad_idx);
        s_state.last_status = ERROR;
        return;
    }

    struct { const char *data; size_t len; } frames[] = {
        { kTelemetryFrame0, sizeof(kTelemetryFrame0) - 1 },
        { kTelemetryFrame1, sizeof(kTelemetryFrame1) - 1 },
        { kTelemetryFrame2, sizeof(kTelemetryFrame2) - 1 },
    };

    for (size_t i = 0; i < sizeof(frames) / sizeof(frames[0]); ++i) {
        if (frames[i].len <= kMaxInputBytes) {
            std::memcpy(s_input_buf, frames[i].data, frames[i].len);
            run_codec_cycle(s_input_buf, frames[i].len);
        }
    }

    LOG("encoded=%u decoded=%u round_trip_ok=%u enc_err=%u dec_err=%u",
        s_state.frames_encoded, s_state.frames_decoded, s_state.round_trip_ok,
        s_state.encode_errors, s_state.decode_errors);
}

#ifdef __cplusplus
} /* extern "C" */
#endif

/*
 * ── Structural compile + run driver (stub mode only) ─────────────────────────
 * When compiled -DVXWORKS_STUB_MODE with a standard GCC hosted toolchain,
 * main() plays the role of the VxWorks startup routine and spawns the task
 * via the stub taskSpawn (which, in stub mode, calls the entry synchronously).
 *
 * On a real VxWorks target, main() does not exist in this form — the board's
 * usrAppInit / RTP main calls taskSpawn, never this driver.
 */
#ifdef VXWORKS_STUB_MODE
int main(void) {
    std::puts("=== AtomBeam VxWorks 7 structural compile + run check ===");
    std::puts("    Stub mode: no real VxWorks kernel or Wind River VSB present.");
    std::puts("    Codec core + VxWorks task/msgQ harness layer compiled and linked.\n");

    taskSpawn("tAbcodec", /*priority=*/100, /*options=*/0, /*stackSize=*/8192,
              (FUNCPTR)abcodecTaskEntry, 0,0,0,0,0,0,0,0,0,0);

    bool ok = (s_state.frames_encoded > 0) &&
              (s_state.round_trip_ok == s_state.frames_encoded) &&
              (s_state.encode_errors == 0) &&
              (s_state.decode_errors == 0) &&
              (s_state.last_status == OK);

    std::printf(
        "\nResult: encoded=%u round_trip_ok=%u enc_err=%u dec_err=%u\n",
        s_state.frames_encoded, s_state.round_trip_ok,
        s_state.encode_errors, s_state.decode_errors);

    std::puts(ok
        ? "PASS — structural compile + telemetry round-trip OK (stub mode)"
        : "FAIL — see log above");
    return ok ? 0 : 1;
}
#endif /* VXWORKS_STUB_MODE */
