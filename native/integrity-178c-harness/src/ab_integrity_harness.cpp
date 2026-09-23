/*
 * ab_integrity_harness.cpp — AtomBeam codec harness for INTEGRITY-178C
 *
 * Shows the freestanding AbCodec core running inside an INTEGRITY-178C
 * Activity execution model. The Activity entry point (ab_codec_activity)
 * is the integration boundary: everything above uses INTEGRITY kernel calls;
 * everything below calls the verified freestanding core unmodified.
 *
 * BUILD MODES
 * ───────────
 *  -DINTEGRITY_STUB_MODE   Structural compile + run check with GCC.
 *                          Stub INTEGRITY headers in include/ replace the real
 *                          GHS kernel headers so the harness type-checks and
 *                          links without the GHS toolchain installed.
 *
 *  (no flag)               Real GHS build: include/ is the GHS toolchain path,
 *                          targeting a real INTEGRITY-178C kernel.
 *
 * STRICT-HONESTY
 * ─────────────
 * A successful structural compile proves the INTEGRATION LAYER compiles
 * correctly against the correct abcodec API. It does NOT:
 *   - Run under a real INTEGRITY-178C kernel
 *   - Satisfy DO-178C Level A tool qualification requirements
 *   - Prove timing or stack behaviour on target hardware
 *   - Replace GHS compiler-qualified builds required for certification
 *
 * See PORT_NOTES.md for the full evidence boundary.
 */

#include "INTEGRITY.h"
#include "abcodec/abcodec.hpp"

/*
 * In stub mode the driver can use hosted printf/memcmp for reporting.
 * On a real INTEGRITY target these are replaced by IOWrite(DebugDevice, ...).
 */
#ifdef INTEGRITY_STUB_MODE
#  include <cstdio>
#  include <cstring>
#  define LOG(fmt, ...) std::printf("[AB-INTEGRITY] " fmt "\n", ##__VA_ARGS__)
#else
#  define LOG(fmt, ...) /* suppress — use IOWrite in production builds */
#endif

/*
 * ── Demo CRTA key ─────────────────────────────────────────────────────────────
 * Non-FIPS demonstration key — same byte values as the reference harness.
 * In production this is delivered via an INTEGRITY MemoryObject provisioned
 * out-of-band during secure boot; it is NOT compiled into the image.
 */
static const uint8_t kDemoKey[] = {
    0xA1, 0xB2, 0xC3, 0xD4, 0xE5, 0xF6, 0x07, 0x18,
    0x29, 0x3A, 0x4B, 0x5C, 0x6D, 0x7E, 0x8F, 0x90,
};

/*
 * ── Maritime AIS codebook (structural sample) ────────────────────────────────
 * AIS Class A position report JSON field-name patterns. In a customer
 * deployment this is replaced by the provisioned reference maritime codebook.
 * The codebook is initialised once at startup (no allocation) and shared
 * read-only across any Activities that access it.
 */
static const uint8_t P00[] = {'"', 't', 'r', 'a', 'c', 'k', 'I', 'd', '"', ':', '"'};
static const uint8_t P01[] = {'M', 'M', 'S', 'I', '-'};
static const uint8_t P02[] = {'"', ',', '"', 'l', 'a', 't', '"', ':'};
static const uint8_t P03[] = {',', '"', 'l', 'o', 'n', '"', ':'};
static const uint8_t P04[] = {',', '"', 'a', 'l', 't', 'M', '"', ':'};
static const uint8_t P05[] = {',', '"', 'h', 'd', 'g', 'D', 'e', 'g', '"', ':'};
static const uint8_t P06[] = {',', '"', 's', 'p', 'd', 'M', 'p', 's', '"', ':'};
static const uint8_t P07[] = {'"', 'U', 'N', 'D', 'E', 'R', 'W', 'A', 'Y', '"'};
static const uint8_t P08[] = {'"', 'A', 'N', 'C', 'H', 'O', 'R', 'E', 'D', '"'};
static const uint8_t P09[] = {'"', 'c', 'h', 'e', 'c', 'k', 's', 'u', 'm', '"', ':'};
static const uint8_t P10[] = {'\r', '\n'};

static const abcodec::CodebookEntry kMaritimeEntries[] = {
    {P00, sizeof P00}, {P01, sizeof P01}, {P02, sizeof P02}, {P03, sizeof P03},
    {P04, sizeof P04}, {P05, sizeof P05}, {P06, sizeof P06}, {P07, sizeof P07},
    {P08, sizeof P08}, {P09, sizeof P09}, {P10, sizeof P10},
};

static const abcodec::Codebook kCodebook{
    kMaritimeEntries,
    static_cast<uint16_t>(sizeof kMaritimeEntries / sizeof kMaritimeEntries[0]),
    abcodec::kCodebookVersion,
};

/*
 * ── Static buffers (no heap allocation after init) ───────────────────────────
 * IEC 61508 and DO-178C both expect that safety-related software does not
 * allocate memory dynamically at runtime. All buffers are statically declared.
 * In a real INTEGRITY deployment these are placed in a locked MemoryObject
 * within the Task's private Address Space.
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
    Error    last_error;
};
static VerifyState s_state = {0, 0, 0, 0, 0, Success};

/*
 * ── Codec exercise ───────────────────────────────────────────────────────────
 * One encode → decode → round-trip verification cycle.
 * The CRTA key is injected (not compiled in for production); here we use
 * the non-FIPS demo key as the prototype example.
 */
static void run_codec_cycle(const uint8_t *input, size_t input_len) {
    /* 1. Encode */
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
        s_state.last_error = InvalidOperation;
        return;
    }
    s_state.frames_encoded++;

    /* 2. Decode (verifies CRC32 + CRTA tag) */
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
        s_state.last_error = InvalidOperation;
        return;
    }
    s_state.frames_decoded++;

    /* 3. Round-trip identity check */
    if (decoded_len == input_len &&
        std::memcmp(s_decode_buf, input, input_len) == 0) {
        s_state.round_trip_ok++;
    } else {
        LOG("ROUND-TRIP MISMATCH (frame #%u)", s_state.frames_encoded);
        s_state.last_error = Failure;
    }
}

/*
 * ── Synthetic AIS test frames ────────────────────────────────────────────────
 * Representative AIS Class A position report payloads.
 * In production these arrive over an INTEGRITY Connection IPC channel from
 * the decoder Activity; the codec core is unmodified regardless of source.
 */
static const char kAisFrame0[] =
    "{\"trackId\":\"MMSI-338000001\",\"lat\":41.23456,\"lon\":-66.78901,"
    "\"altM\":0,\"hdgDeg\":135,\"spdMps\":5.12,\"navStatus\":\"UNDERWAY\","
    "\"checksum\":\"a1b2c3d4e5f6\"}";

static const char kAisFrame1[] =
    "{\"trackId\":\"MMSI-338000002\",\"lat\":41.23890,\"lon\":-66.77654,"
    "\"altM\":0,\"hdgDeg\":220,\"spdMps\":3.77,\"navStatus\":\"UNDERWAY\","
    "\"checksum\":\"b2c3d4e5f6a1\"}";

static const char kAisFrame2[] =
    "{\"trackId\":\"MMSI-338000003\",\"lat\":41.20001,\"lon\":-66.80003,"
    "\"altM\":0,\"hdgDeg\":0,\"spdMps\":0.00,\"navStatus\":\"ANCHORED\","
    "\"checksum\":\"c3d4e5f6a1b2\"}";

/*
 * ── INTEGRITY Activity entry point ───────────────────────────────────────────
 *
 * In a real INTEGRITY system the MULTI IDE / GHS linker connects this symbol
 * to the Task's initial Activity entry in the INTEGRITY.ldf project descriptor.
 * Signature is always `void function_name(void)`.
 *
 * Execution model:
 *   1. INTEGRITY kernel schedules this Activity after Address Space setup.
 *   2. Codebook validation (one-time; static data, no allocation).
 *   3. Process test frames (production: read from Connection IPC).
 *   4. Signal EVENT_COMPLETE to parent Task.
 *   5. Idle wait for EVENT_SHUTDOWN.
 */
#ifdef __cplusplus
extern "C" {
#endif

void ab_codec_activity(void) {
    LOG("INTEGRITY-178C Activity started (%zu codebook entries)", (size_t)kCodebook.count);

    /* Validate codebook before processing (a necessary precondition) */
    uint16_t bad_idx = 0;
    if (!abcodec::codebookValid(kCodebook, &bad_idx)) {
        LOG("Codebook invalid at entry %u — aborting", (unsigned)bad_idx);
        s_state.last_error = InvalidArgument;
        /* Signal error to parent — do not process frames */
        Task parent = nullptr;
        RunningTask(&parent);
        SetGHSNamedEvents(parent, EVENT_ERROR);
        Value ev = EVENT_SHUTDOWN;
        WaitForAnyEvent(&ev);
        return;
    }

    /* Process test frames */
    struct { const char *data; size_t len; } frames[] = {
        { kAisFrame0, sizeof(kAisFrame0) - 1 },
        { kAisFrame1, sizeof(kAisFrame1) - 1 },
        { kAisFrame2, sizeof(kAisFrame2) - 1 },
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

    /* Signal parent Task */
    Task parent = nullptr;
    RunningTask(&parent);
    SetGHSNamedEvents(parent,
        (s_state.last_error == Success) ? EVENT_COMPLETE : EVENT_ERROR);

    /* Idle wait for shutdown */
    Value ev = EVENT_SHUTDOWN;
    WaitForAnyEvent(&ev);
}

#ifdef __cplusplus
} /* extern "C" */
#endif

/*
 * ── Structural compile + run driver (stub mode only) ─────────────────────────
 * When compiled -DINTEGRITY_STUB_MODE with a standard GCC hosted toolchain,
 * main() drives the Activity so the structural test prints a result.
 *
 * On a real INTEGRITY target, main() is replaced by the kernel scheduler —
 * ab_codec_activity() is called by the runtime, never by main().
 */
#ifdef INTEGRITY_STUB_MODE
int main(void) {
    std::puts("=== AtomBeam INTEGRITY-178C structural compile + run check ===");
    std::puts("    Stub mode: no real INTEGRITY-178C kernel present.");
    std::puts("    Codec core + INTEGRITY harness layer compiled and linked.\n");

    ab_codec_activity();

    bool ok = (s_state.frames_encoded > 0) &&
              (s_state.round_trip_ok == s_state.frames_encoded) &&
              (s_state.encode_errors == 0) &&
              (s_state.decode_errors == 0) &&
              (s_state.last_error == Success);

    std::printf(
        "\nResult: encoded=%u round_trip_ok=%u enc_err=%u dec_err=%u\n",
        s_state.frames_encoded, s_state.round_trip_ok,
        s_state.encode_errors, s_state.decode_errors);

    std::puts(ok
        ? "PASS — structural compile + AIS round-trip OK (stub mode)"
        : "FAIL — see log above");
    return ok ? 0 : 1;
}
#endif /* INTEGRITY_STUB_MODE */
