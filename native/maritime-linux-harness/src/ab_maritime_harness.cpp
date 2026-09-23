/*
 * ab_maritime_harness.cpp — AtomBeam codec harness for embedded Linux (maritime edge)
 *
 * Shows the freestanding AbCodec core running inside a two-thread POSIX
 * pthread execution model shaped like a shipboard AIS ingest pipeline:
 * an "ingest" thread hands frames to a "codec" thread over a static,
 * mutex-protected ring buffer (no heap allocation, no POSIX mqueue). Every
 * API called here — pthread_create, pthread_mutex_*, pthread_cond_* — is
 * the REAL glibc implementation. There is no stub layer in this harness.
 *
 * WHY THAT IS DIFFERENT FROM THE VXWORKS / INTEGRITY-178C HARNESSES
 * ──────────────────────────────────────────────────────────────────
 * The VxWorks and INTEGRITY-178C harnesses in this repo compile against
 * STUB kernel headers (include/vxWorks.h, include/INTEGRITY.h) because a
 * licensed Wind River / Green Hills toolchain is not available here. Their
 * "structural" pass proves the integration layer TYPE-CHECKS against the
 * real kernel API shape — it does not run under the real kernel.
 *
 * "Embedded Linux" is not a licensed, closed toolchain — it IS Linux. A
 * standard hosted GCC build on this build host links and runs against the
 * same glibc pthread implementation a shipboard embedded-Linux board would
 * use. So this harness is not a structural stub: it is a genuine POSIX
 * multi-threaded run, on the build host, of the exact integration pattern
 * (ingest thread -> bounded ring buffer -> codec thread) a maritime port
 * would ship. See PORT_NOTES.md for precisely what that does and does not
 * establish about the actual target board.
 *
 * STRICT-HONESTY
 * ──────────────
 * A passing run proves:
 *   - The integration layer compiles and LINKS against real pthread APIs.
 *   - The ingest -> ring buffer -> codec thread hand-off runs correctly and
 *     deterministically on synthetic AIS-shaped frames, under real OS
 *     preemptive scheduling (not a stub).
 *   - No dynamic allocation after start-up (the ring buffer and all codec
 *     workspaces are static).
 * A passing run does NOT prove:
 *   - Anything about the specific shipboard board, its BSP, kernel config
 *     (e.g., PREEMPT_RT), or its real AIS/NMEA-0183 serial receiver driver.
 *   - Type approval, cyber-resilience findings, a SIL, or a Navy ATO.
 *   - Timing (WCET) or footprint on representative maritime hardware.
 *
 * See PORT_NOTES.md for the full evidence boundary.
 */

#include <pthread.h>

#include <cstdio>
#include <cstring>

#include "abcodec/abcodec.hpp"

#define LOG(fmt, ...) std::printf("[AB-MARITIME] " fmt "\n", ##__VA_ARGS__)

/*
 * ── Demo CRTA key ─────────────────────────────────────────────────────────
 * Non-FIPS demonstration key — same byte values as the VxWorks and
 * INTEGRITY-178C harnesses, so results are directly comparable across
 * ports. In production this is delivered via an out-of-band provisioning
 * channel (e.g., secure boot + a hardware key store); it is NOT compiled
 * into the image.
 */
static const uint8_t kDemoKey[] = {
    0xA1, 0xB2, 0xC3, 0xD4, 0xE5, 0xF6, 0x07, 0x18,
    0x29, 0x3A, 0x4B, 0x5C, 0x6D, 0x7E, 0x8F, 0x90,
};

/*
 * ── Maritime AIS codebook ────────────────────────────────────────────────
 * AIS Class A position report JSON field-name patterns — the same pattern
 * established in ../integrity-178c-harness/src/ab_integrity_harness.cpp
 * (that harness names it a "structural sample" for a DO-178C avionics
 * port; here it is the codebook the maritime port itself would ship). In a
 * customer deployment this is replaced by the provisioned reference maritime
 * codebook.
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
 * ── Static buffers (no heap allocation after start-up) ───────────────────
 * IACS UR E22 (software quality) and IEC 61508 both expect that
 * quality/safety-relevant software does not allocate memory dynamically at
 * runtime. All buffers, including the ring buffer below, are statically
 * declared.
 */
static constexpr size_t kMaxInputBytes = 512;
static constexpr size_t kMaxFrameBytes =
    abcodec::frameBound(kMaxInputBytes) + /* conservative overhead */ 64;

/*
 * ── Bounded ring buffer between the ingest and codec threads ────────────
 * A real embedded-Linux port would replace the "ingest" side with the
 * shipboard AIS/NMEA-0183 serial driver (or a socket from an NMEA gateway)
 * and the "codec" side with whatever downstream link/store consumes the
 * encoded frames. The ring buffer itself — fixed capacity, no allocation,
 * mutex + condition-variable hand-off — is the real integration pattern.
 */
static constexpr size_t kRingCapacity = 4;

struct RingSlot {
  uint8_t data[kMaxInputBytes];
  size_t len;
};

static RingSlot s_ring[kRingCapacity];
static size_t s_ring_head = 0; // next slot the ingest thread writes
static size_t s_ring_tail = 0; // next slot the codec thread reads
static size_t s_ring_count = 0;
static bool s_ingest_done = false;

static pthread_mutex_t s_ring_mutex = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t s_ring_not_empty = PTHREAD_COND_INITIALIZER;
static pthread_cond_t s_ring_not_full = PTHREAD_COND_INITIALIZER;

/*
 * ── Shared verification state ────────────────────────────────────────────
 */
struct VerifyState {
  uint32_t frames_encoded;
  uint32_t frames_decoded;
  uint32_t round_trip_ok;
  uint32_t encode_errors;
  uint32_t decode_errors;
  bool ok;
};
static VerifyState s_state = {0, 0, 0, 0, 0, true};

static uint8_t s_frame_buf[kMaxFrameBytes];
static uint8_t s_decode_buf[kMaxInputBytes];

/*
 * One encode -> decode -> round-trip verification cycle, run on the codec
 * thread once a frame is dequeued from the ring buffer.
 */
static void run_codec_cycle(const uint8_t* input, size_t input_len) {
  size_t frame_len = 0;
  abcodec::Status enc_st = abcodec::encodeFrame(
      input, input_len, s_frame_buf, kMaxFrameBytes, &frame_len, kCodebook,
      kDemoKey, sizeof kDemoKey);

  if (enc_st != abcodec::Status::Ok) {
    LOG("encodeFrame error: %s (input_len=%zu)", abcodec::statusName(enc_st), input_len);
    s_state.encode_errors++;
    s_state.ok = false;
    return;
  }
  s_state.frames_encoded++;

  size_t decoded_len = 0;
  abcodec::Status dec_st = abcodec::decodeFrame(
      s_frame_buf, frame_len, s_decode_buf, kMaxInputBytes, &decoded_len,
      kCodebook, kDemoKey, sizeof kDemoKey);

  if (dec_st != abcodec::Status::Ok) {
    LOG("decodeFrame error: %s", abcodec::statusName(dec_st));
    s_state.decode_errors++;
    s_state.ok = false;
    return;
  }
  s_state.frames_decoded++;

  if (decoded_len == input_len && std::memcmp(s_decode_buf, input, input_len) == 0) {
    s_state.round_trip_ok++;
  } else {
    LOG("ROUND-TRIP MISMATCH (frame #%u)", s_state.frames_encoded);
    s_state.ok = false;
  }
}

/*
 * ── Synthetic AIS test frames ─────────────────────────────────────────────
 * Representative AIS Class A position report payloads. In production these
 * arrive over the shipboard AIS/NMEA-0183 receiver; the codec core is
 * unmodified regardless of source.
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

static const struct {
  const char* data;
  size_t len;
} kFrames[] = {
    {kAisFrame0, sizeof(kAisFrame0) - 1},
    {kAisFrame1, sizeof(kAisFrame1) - 1},
    {kAisFrame2, sizeof(kAisFrame2) - 1},
};
static constexpr size_t kFrameCount = sizeof(kFrames) / sizeof(kFrames[0]);

/*
 * ── Ingest thread ─────────────────────────────────────────────────────────
 * Stands in for the shipboard AIS/NMEA-0183 receiver driver. On a real
 * board this thread would block on a UART read (or a socket from an NMEA
 * gateway) instead of iterating a static array.
 */
static void* ingest_thread_main(void* /*arg*/) {
  for (size_t i = 0; i < kFrameCount; ++i) {
    pthread_mutex_lock(&s_ring_mutex);
    while (s_ring_count == kRingCapacity) {
      pthread_cond_wait(&s_ring_not_full, &s_ring_mutex);
    }
    RingSlot& slot = s_ring[s_ring_head];
    std::memcpy(slot.data, kFrames[i].data, kFrames[i].len);
    slot.len = kFrames[i].len;
    s_ring_head = (s_ring_head + 1) % kRingCapacity;
    s_ring_count++;
    pthread_cond_signal(&s_ring_not_empty);
    pthread_mutex_unlock(&s_ring_mutex);
  }

  pthread_mutex_lock(&s_ring_mutex);
  s_ingest_done = true;
  pthread_cond_signal(&s_ring_not_empty);
  pthread_mutex_unlock(&s_ring_mutex);
  return nullptr;
}

/*
 * ── Codec thread ──────────────────────────────────────────────────────────
 * The integration boundary: everything above is real POSIX thread/mutex/
 * condvar plumbing; everything inside run_codec_cycle() calls the verified
 * freestanding core unmodified.
 */
static void* codec_thread_main(void* /*arg*/) {
  for (;;) {
    pthread_mutex_lock(&s_ring_mutex);
    while (s_ring_count == 0 && !s_ingest_done) {
      pthread_cond_wait(&s_ring_not_empty, &s_ring_mutex);
    }
    if (s_ring_count == 0 && s_ingest_done) {
      pthread_mutex_unlock(&s_ring_mutex);
      break;
    }
    RingSlot slot = s_ring[s_ring_tail];
    s_ring_tail = (s_ring_tail + 1) % kRingCapacity;
    s_ring_count--;
    pthread_cond_signal(&s_ring_not_full);
    pthread_mutex_unlock(&s_ring_mutex);

    run_codec_cycle(slot.data, slot.len);
  }
  return nullptr;
}

int main(void) {
  std::puts("=== AtomBeam embedded-Linux (maritime AIS) harness ===");
  std::puts("    Real POSIX pthreads — no stub kernel, no licensed toolchain required.");
  std::printf("    Codebook entries: %zu\n\n", (size_t)kCodebook.count);

  uint16_t bad_idx = 0;
  if (!abcodec::codebookValid(kCodebook, &bad_idx)) {
    LOG("Codebook invalid at entry %u — aborting", (unsigned)bad_idx);
    return 1;
  }

  pthread_t ingest_tid, codec_tid;
  pthread_create(&codec_tid, nullptr, codec_thread_main, nullptr);
  pthread_create(&ingest_tid, nullptr, ingest_thread_main, nullptr);

  pthread_join(ingest_tid, nullptr);
  pthread_join(codec_tid, nullptr);

  LOG("encoded=%u decoded=%u round_trip_ok=%u enc_err=%u dec_err=%u",
      s_state.frames_encoded, s_state.frames_decoded, s_state.round_trip_ok,
      s_state.encode_errors, s_state.decode_errors);

  bool ok = s_state.ok && (s_state.frames_encoded == kFrameCount) &&
            (s_state.round_trip_ok == kFrameCount) &&
            (s_state.encode_errors == 0) && (s_state.decode_errors == 0);

  std::printf("\nResult: encoded=%u round_trip_ok=%u enc_err=%u dec_err=%u\n",
              s_state.frames_encoded, s_state.round_trip_ok, s_state.encode_errors,
              s_state.decode_errors);

  std::puts(ok
                ? "PASS — real pthread ingest/codec round trip OK on AIS frames"
                : "FAIL — see log above");
  return ok ? 0 : 1;
}
