// telemetry_safertos.cpp — SafeRTOS-SUBSET reference integration.
//
// This single source has TWO roles, both machine-checked by tools/run_gate.sh:
//
//   (A) STATIC subset reference (the strong enforcement). It is compiled -c against
//       safertos/FreeRTOSConfig.h with configSUPPORT_DYNAMIC_ALLOCATION 0 /
//       configSUPPORT_STATIC_ALLOCATION 1 / INCLUDE_vTaskDelete 0, and textually
//       scanned by tools/safertos_conformance.py.
//       HOW IT IS ENFORCED (two independent gates — see ../tools/run_gate.sh):
//         1. COMPILER: built -c against safertos/FreeRTOSConfig.h. The kernel headers
//            then do not even DECLARE the dynamic-CREATION family (xTaskCreate /
//            xQueueCreate / xSemaphoreCreate-family / xTimerCreate / ...), so
//            referencing one fails to compile — the compiler is the enforcement for
//            creation APIs, not a promise.
//            HONEST SCOPE: this kernel version declares vTaskDelete and
//            pvPortMalloc/pvPortCalloc/vPortFree UNCONDITIONALLY (INCLUDE_vTaskDelete
//            only gates the .c IMPLEMENTATION in tasks.c, not the header declaration;
//            portable.h has no guard on the heap functions) — those four tokens
//            compile clean regardless of config and are caught ONLY by the scanner
//            below, never by the compiler. See ../tools/test_safertos_compile_check.py.
//         2. SCANNER: tools/safertos_conformance.py textually proves the source uses
//            only the allowlisted subset and asserts the config values above; it is
//            the ONLY enforcement for vTaskDelete/pvPortMalloc/pvPortCalloc/vPortFree.
//
//   (B) RUNNABLE static-allocation demonstrator (this file now also EXECUTES). The
//       same source is linked against the in-repo FreeRTOS kernel + its GCC/POSIX
//       ("Linux simulator") port — but WITHOUT any heap_*.c and with software timers
//       off — and RUN on the build host under the REAL FreeRTOS scheduler. It
//       round-trips telemetry (encode -> static FreeRTOS queue -> decode), exercises
//       the freestanding edge gate, and emits a machine-readable run record. This
//       demonstrates the subset version actually works under a scheduler, not merely
//       that it compiles.
//
// WHAT KEEPS IT INSIDE THE SUBSET
// -------------------------------
//   * STATIC allocation only — xTaskCreateStatic / xQueueCreateStatic over
//     caller-owned buffers; no pvPortMalloc, no kernel heap (heap_*.c is NOT linked),
//     no C/C++ heap, no dynamic task/queue creation.
//   * NO task deletion — a finished task ends with vTaskSuspend(nullptr), never
//     vTaskDelete (which the SafeRTOS subset forbids and the allowlist scanner enforces).
//   * BOUNDED resources — every task stack, the queue, and its storage are
//     fixed-size, compile-time-constant, statically owned objects.
//
// HONESTY (do not weaken — see ../README.md, README.md, PORT_NOTES.md):
//   * This is NOT SafeRTOS. SafeRTOS (WITTENSTEIN high integrity systems) is a
//     licensed, pre-certified kernel; it cannot be built against or certified here.
//   * The RUN is host-side under the GCC/POSIX simulator: NOT on-target execution,
//     NOT a WCET/footprint proof, NOT certification. Any "latency" reported is host
//     wall-clock under the simulator — an ordering/functional signal only.
//   * The subset integration allocates nothing dynamically, but the POSIX port's own
//     thread plumbing (pthread + libc) still uses host libc under the simulator; a
//     real target port would not. That host plumbing is outside the integration and
//     independent of the kernel's (disabled) dynamic-allocation support.
//   * The codec behind the seam is the in-repo REFERENCE codec, not AtomBeam's
//     delivered production codec; edge keys are non-FIPS DEMO material.

#include "FreeRTOS.h"
#include "task.h"
#include "queue.h"

#include "reference_codec.h"
#include "abcodec/abcodec.hpp"
#include "abgate/abgate.hpp"

#include <cstdint>
#include <cstddef>
#include <cstring>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <ctime>

namespace {

// ---- Telemetry record (compact little-endian binary, no struct padding) ---------
constexpr std::size_t kTeleLen = 24u;
constexpr std::size_t kFrameCap = 160u;  // >= reference_codec_frame_bound(kTeleLen)

enum SampleKind : std::uint32_t {
  KIND_CLEAN = 0,        // in-range + consistent  -> expect Verified
  KIND_CONSISTENCY = 1,  // supersonic-at-low-alt  -> expect Caveated (soft)
  KIND_RANGE = 2,        // speed out of range     -> expect Rejected (hard)
  KIND_TAMPER = 3,       // frame byte flipped     -> expect decode failure
  KIND_DONE = 0xFFFFFFFFu
};

struct TeleMsg {
  std::uint32_t kind;
  std::uint64_t seq;
  std::uint32_t frameLen;
  std::uint8_t frame[kFrameCap];
};

// The demonstrator script: mostly clean telemetry plus negative/anomaly controls,
// so the gate is shown DISCRIMINATING, not rubber-stamping. Kept small: the point is
// to prove the subset version round-trips under a real scheduler, not to benchmark.
const std::uint32_t kScript[] = {
    KIND_CLEAN, KIND_CLEAN, KIND_CLEAN, KIND_CLEAN,
    KIND_CONSISTENCY, KIND_RANGE, KIND_TAMPER};
constexpr std::size_t kScriptLen = sizeof kScript / sizeof kScript[0];

// ---- Bounded, statically-owned RTOS objects ------------------------------------
// Every resource below is fixed-size and compile-time constant. Nothing is created
// dynamically; the scheduler is handed caller-owned storage.
constexpr std::size_t kQueueLength = 8u;                 // bounded queue depth
constexpr std::uint32_t kTaskStackWords = configMINIMAL_STACK_SIZE;

StaticQueue_t gQueueCb;
std::uint8_t gQueueStorage[kQueueLength * sizeof(TeleMsg)];
QueueHandle_t gQueue = nullptr;

StaticTask_t gEncoderTcb;
StackType_t gEncoderStack[kTaskStackWords];
StaticTask_t gDecoderTcb;
StackType_t gDecoderStack[kTaskStackWords];

// ---- LE serialization helpers ---------------------------------------------------
void putU64(std::uint8_t* p, std::uint64_t v) {
  for (int i = 0; i < 8; ++i) p[i] = static_cast<std::uint8_t>((v >> (i * 8)) & 0xFF);
}
void putI32(std::uint8_t* p, std::int32_t v) {
  std::uint32_t u = static_cast<std::uint32_t>(v);
  for (int i = 0; i < 4; ++i) p[i] = static_cast<std::uint8_t>((u >> (i * 8)) & 0xFF);
}
std::int32_t getI32(const std::uint8_t* p) {
  std::uint32_t u = 0;
  for (int i = 0; i < 4; ++i) u |= static_cast<std::uint32_t>(p[i]) << (i * 8);
  return static_cast<std::int32_t>(u);
}

void fields(std::uint32_t kind, std::uint64_t seq, std::int32_t& altMilli,
            std::int32_t& spdMilli, std::int32_t& battMilli, std::int32_t& hdgMilli) {
  const std::int32_t altBase = 500 + static_cast<std::int32_t>((seq * 37u) % 9000u);
  const std::int32_t spdBase = 50 + static_cast<std::int32_t>((seq * 13u) % 400u);
  const std::int32_t batt = 100 - static_cast<std::int32_t>(seq % 100u);
  const std::int32_t hdg = static_cast<std::int32_t>((seq * 7u) % 360u);
  altMilli = altBase * 1000;
  spdMilli = spdBase * 1000;
  battMilli = batt * 1000;
  hdgMilli = hdg * 1000;
  if (kind == KIND_CONSISTENCY) {   // supersonic-at-low-alt: soft consistency fail
    spdMilli = 700 * 1000;          // > 600, still within [0,1200] (no hard fail)
    altMilli = 200 * 1000;          // < 1000
  } else if (kind == KIND_RANGE) {  // out-of-range speed: hard range fail
    spdMilli = 1500 * 1000;         // > 1200 max
  }
}

void buildSample(std::uint32_t kind, std::uint64_t seq, std::uint8_t* out,
                 std::size_t* outLen) {
  std::int32_t altMilli, spdMilli, battMilli, hdgMilli;
  fields(kind, seq, altMilli, spdMilli, battMilli, hdgMilli);
  putU64(out + 0, seq);
  putI32(out + 8, altMilli);
  putI32(out + 12, spdMilli);
  putI32(out + 16, battMilli);
  putI32(out + 20, hdgMilli);
  *outLen = kTeleLen;
}

// ---- Edge-gate crypto/math injection (integration layer; host primitives) -------
void hostSha256(const std::uint8_t* d, std::size_t n, std::uint8_t out[32]) noexcept {
  abcodec::sha256(d, n, out);
}
bool hostHmac(const std::uint8_t* k, std::size_t kl, const std::uint8_t* m,
              std::size_t ml, std::uint8_t out[32]) noexcept {
  abcodec::hmacSha256(k, kl, m, ml, out);
  return true;
}
double hostLn(double x) noexcept { return std::log(x); }
double hostExp(double x) noexcept { return std::exp(x); }

const std::uint8_t kEdgeKey[] = {
    0x45, 0x44, 0x47, 0x45, 0x2D, 0x44, 0x45, 0x4D,
    0x4F, 0x2D, 0x4B, 0x45, 0x59, 0x2D, 0x31, 0x00};

bool hostResolve(void* ctx, const char* keyId, const std::uint8_t** keyOut,
                 std::size_t* keyLenOut) noexcept {
  (void)ctx;
  if (!keyId || std::strcmp(keyId, "link-key-1") != 0) return false;
  *keyOut = kEdgeKey;
  *keyLenOut = sizeof kEdgeKey;
  return true;
}

void crtaPreimage(std::uint8_t* m, std::size_t* mLen, const char* cbId,
                  const char* cbVer, const std::uint8_t* bits, std::size_t bitsLen,
                  std::uint64_t seq) {
  std::size_t n = 0;
  for (const char* p = cbId; *p; ++p) m[n++] = static_cast<std::uint8_t>(*p);
  m[n++] = 0x1F;
  for (const char* p = cbVer; *p; ++p) m[n++] = static_cast<std::uint8_t>(*p);
  m[n++] = 0x1F;
  for (std::size_t i = 0; i < bitsLen; ++i) m[n++] = bits[i];
  m[n++] = 0x1F;
  for (int i = 0; i < 8; ++i) m[n++] = static_cast<std::uint8_t>((seq >> (i * 8)) & 0xFF);
  *mLen = n;
}

// Host monotonic clock in microseconds (integration layer; NOT a target WCET).
std::uint64_t nowMicros() {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return static_cast<std::uint64_t>(ts.tv_sec) * 1000000ULL +
         static_cast<std::uint64_t>(ts.tv_nsec) / 1000ULL;
}

const char* verdictName(abgate::Verdict v) {
  switch (v) {
    case abgate::Verdict::Verified: return "verified";
    case abgate::Verdict::Caveated: return "caveated";
    case abgate::Verdict::Rejected: return "rejected";
  }
  return "?";
}

abgate::Config buildGateConfig() {
  using abgate::FieldType;
  using abgate::PredOp;
  using abgate::Severity;

  static const abgate::FieldSpec kFields[] = {
      {"altM", FieldType::F64, true, 0.0, true, 20000.0, Severity::Hard},
      {"speedMps", FieldType::F64, true, 0.0, true, 1200.0, Severity::Hard},
      {"batteryPct", FieldType::F64, true, 0.0, true, 100.0, Severity::Soft},
  };
  static const char* const kRequired[] = {"altM", "speedMps"};
  static const abgate::ConsistencyRule kRules[] = {
      {"consistency.supersonic-lowalt", Severity::Soft,
       {"speedMps", PredOp::Gt, 600.0}, {"altM", PredOp::Gte, 1000.0}},
  };
  static const abgate::SchemaSpec kSchemas[] = {
      {"telemetry", kFields, 3, kRequired, 2, true, 16, 64, kRules, 1},
  };
  static const char* const kVersions[] = {"1.0.0"};
  static const abgate::CodebookSpec kCb[] = {{"cb-link16", kVersions, 1}};

  abgate::Config cfg{};
  cfg.vts.epsHard = 1e-4f;
  cfg.vts.epsSoft = 0.5f;
  cfg.vts.rhoFloor = 0.85f;
  cfg.vts.defaultWeight = 1.0f;
  const struct { const char* fam; float w; } kFW[] = {
      {"codebook", 2.5f}, {"schema", 2.5f}, {"range", 2.5f}, {"corruption", 2.5f},
      {"codeword", 2.5f}, {"drift", 0.8f}, {"consistency", 1.5f}};
  cfg.vts.weightCount = sizeof kFW / sizeof kFW[0];
  for (std::size_t i = 0; i < cfg.vts.weightCount; ++i) {
    std::size_t j = 0;
    for (; kFW[i].fam[j] && j + 1 < abgate::kMaxFamilyLen; ++j)
      cfg.vts.weights[i].family[j] = kFW[i].fam[j];
    cfg.vts.weights[i].family[j] = '\0';
    cfg.vts.weights[i].weight = kFW[i].w;
  }
  cfg.fastPathBudgetMicros = 1000;
  cfg.crypto.hmacSha256 = hostHmac;
  cfg.crypto.sha256 = hostSha256;
  cfg.crypto.ed25519Sign = nullptr;
  cfg.math.ln = hostLn;
  cfg.math.exp = hostExp;
  cfg.keys.resolve = hostResolve;
  cfg.keys.ctx = nullptr;
  cfg.codebooks = kCb;
  cfg.codebookCount = 1;
  cfg.schemas = kSchemas;
  cfg.schemaCount = 1;
  return cfg;
}

// ---- Bounded run accumulator (no dynamic state) ---------------------------------
struct RunState {
  int sent = 0;
  int received = 0;
  int decodedOk = 0;
  int roundtripOk = 0;
  int verified = 0;
  int caveated = 0;
  int rejected = 0;
  int tamperCaught = 0;
  int expectationMismatch = 0;
  std::uint64_t latMin = ~0ULL;
  std::uint64_t latMax = 0;
  std::uint64_t latSum = 0;
  int latCount = 0;
};
RunState gRun;

// ---- Encoder task: static, ends by SUSPEND (never vTaskDelete) -------------------
void encoderTask(void* arg) {
  (void)arg;
  std::uint64_t seq = 1;
  for (std::size_t s = 0; s < kScriptLen; ++s, ++seq) {
    TeleMsg msg{};
    msg.kind = kScript[s];
    msg.seq = seq;
    std::uint8_t tele[kTeleLen];
    std::size_t teleLen = 0;
    buildSample(msg.kind, seq, tele, &teleLen);
    std::size_t frameLen = 0;
    const reference_codec_status_t st =
        reference_codec_encode(tele, teleLen, msg.frame, kFrameCap, &frameLen);
    configASSERT(st == REFERENCE_CODEC_OK);
    msg.frameLen = static_cast<std::uint32_t>(frameLen);
    if (msg.kind == KIND_TAMPER) {
      // Corrupt one payload byte to exercise the decoder's integrity check.
      msg.frame[abcodec::kHeaderLen + 1] ^= 0x01;
    }
    xQueueSend(gQueue, &msg, portMAX_DELAY);
    gRun.sent++;
  }
  TeleMsg done{};
  done.kind = KIND_DONE;
  xQueueSend(gQueue, &done, portMAX_DELAY);
  // SafeRTOS subset: a completed task is SUSPENDED, not deleted.
  vTaskSuspend(nullptr);
}

// ---- Report / exit --------------------------------------------------------------
void emitReportAndExit();

// ---- Decoder task ---------------------------------------------------------------
void decoderTask(void* arg) {
  (void)arg;
  const abgate::Config cfg = buildGateConfig();
  for (;;) {
    TeleMsg msg{};
    if (xQueueReceive(gQueue, &msg, portMAX_DELAY) != pdTRUE) continue;
    if (msg.kind == KIND_DONE) { emitReportAndExit(); }
    gRun.received++;

    const std::uint64_t t0 = nowMicros();
    std::uint8_t decoded[kTeleLen + 8];
    std::size_t decodedLen = 0;
    const reference_codec_status_t dst =
        reference_codec_decode(msg.frame, msg.frameLen, decoded, sizeof decoded, &decodedLen);

    if (msg.kind == KIND_TAMPER) {
      if (dst != REFERENCE_CODEC_OK) {
        gRun.tamperCaught++;  // negative control: corruption correctly rejected
      } else {
        gRun.expectationMismatch++;
      }
      continue;
    }

    if (dst != REFERENCE_CODEC_OK) { gRun.expectationMismatch++; continue; }
    gRun.decodedOk++;

    std::uint8_t expect[kTeleLen];
    std::size_t expectLen = 0;
    buildSample(msg.kind, msg.seq, expect, &expectLen);
    const bool rt = decodedLen == expectLen && std::memcmp(decoded, expect, expectLen) == 0;
    if (rt) gRun.roundtripOk++;

    const double altM = getI32(decoded + 8) / 1000.0;
    const double speedMps = getI32(decoded + 12) / 1000.0;
    const double battPct = getI32(decoded + 16) / 1000.0;
    abgate::FieldView fv[3];
    fv[0] = {"altM", abgate::FieldType::F64, 0, altM, nullptr, 0};
    fv[1] = {"speedMps", abgate::FieldType::F64, 0, speedMps, nullptr, 0};
    fv[2] = {"batteryPct", abgate::FieldType::F64, 0, battPct, nullptr, 0};

    std::uint8_t bits[4];
    putI32(reinterpret_cast<std::uint8_t*>(bits), static_cast<std::int32_t>(msg.seq));
    std::uint8_t pre[64];
    std::size_t preLen = 0;
    crtaPreimage(pre, &preLen, "cb-link16", "1.0.0", bits, sizeof bits, msg.seq);
    abgate::CodewordView cw{};
    cw.keyId = "link-key-1";
    cw.bits = bits;
    cw.bitsLen = sizeof bits;
    cw.sequence = msg.seq;
    hostHmac(kEdgeKey, sizeof kEdgeKey, pre, preLen, cw.tag);

    abgate::PayloadView pv{};
    pv.payloadId = "telemetry";
    pv.codebookId = "cb-link16";
    pv.codebookVersion = "1.0.0";
    pv.sourceNode = "safertos-subset-node";
    pv.schemaId = "telemetry";
    pv.decodedAtUnixMicros = 1700000000000000ULL + msg.seq;
    pv.fields = fv;
    pv.fieldCount = 3;
    pv.decodedBytes = decodedLen;
    pv.codeword = &cw;

    abgate::Receipt rc{};
    abgate::Timing tm{};
    const abgate::Status gst = abgate::verify(pv, cfg, rc, tm);
    const std::uint64_t t1 = nowMicros();
    const std::uint64_t dt = t1 - t0;
    gRun.latSum += dt;
    gRun.latCount++;
    if (dt < gRun.latMin) gRun.latMin = dt;
    if (dt > gRun.latMax) gRun.latMax = dt;

    abgate::Verdict expectV = abgate::Verdict::Verified;
    if (msg.kind == KIND_CONSISTENCY) expectV = abgate::Verdict::Caveated;
    else if (msg.kind == KIND_RANGE) expectV = abgate::Verdict::Rejected;

    if (gst != abgate::Status::Ok) { gRun.expectationMismatch++; continue; }
    switch (rc.verdict) {
      case abgate::Verdict::Verified: gRun.verified++; break;
      case abgate::Verdict::Caveated: gRun.caveated++; break;
      case abgate::Verdict::Rejected: gRun.rejected++; break;
    }
    if (!rt || rc.verdict != expectV) gRun.expectationMismatch++;
  }
}

// ---- Machine-readable run record + deterministic process exit -------------------
// Emitting the report uses host stdio (an ordinary host-side I/O sink, the same
// class of host plumbing as the POSIX port's own libc use). It is NOT an RTOS API
// and does not allocate on behalf of the integration.
void emitReportAndExit() {
  int expClean = 0, expCons = 0, expRange = 0, expTamper = 0;
  for (std::size_t s = 0; s < kScriptLen; ++s) {
    switch (kScript[s]) {
      case KIND_CLEAN: ++expClean; break;
      case KIND_CONSISTENCY: ++expCons; break;
      case KIND_RANGE: ++expRange; break;
      case KIND_TAMPER: ++expTamper; break;
      default: break;
    }
  }
  const int expFrames = expClean + expCons + expRange + expTamper;
  const int gatedFrames = expClean + expCons + expRange;

  const bool cDelivery = gRun.received == expFrames && gRun.sent == expFrames;
  const bool cRoundtrip = gRun.roundtripOk == gatedFrames;
  const bool cVerified = gRun.verified == expClean;
  const bool cCaveated = gRun.caveated == expCons;
  const bool cRejected = gRun.rejected == expRange;
  const bool cTamper = gRun.tamperCaught == expTamper;
  const bool cNoMismatch = gRun.expectationMismatch == 0;
  const bool overall = cDelivery && cRoundtrip && cVerified && cCaveated &&
                       cRejected && cTamper && cNoMismatch;

  const std::uint64_t latMin = gRun.latCount ? gRun.latMin : 0;
  const std::uint64_t latAvg = gRun.latCount ? gRun.latSum / (std::uint64_t)gRun.latCount : 0;
  const std::uint64_t latMax = gRun.latMax;

  std::printf("{\n");
  std::printf("  \"layer\": \"safertos-subset-static-posix-sim\",\n");
  std::printf("  \"kernel\": \"FreeRTOS Kernel V11.1.0 (GCC/POSIX simulator, STATIC allocation only; no kernel heap, no timers)\",\n");
  std::printf("  \"backend\": \"%s\",\n", reference_codec_backend_name());
  std::printf("  \"scope\": \"Runs the SafeRTOS-SUBSET integration (static allocation only: "
              "xTaskCreateStatic/xQueueCreateStatic over caller-owned buffers, no kernel "
              "heap, no task deletion) under the REAL FreeRTOS scheduler via the GCC/POSIX "
              "simulator on the BUILD HOST. NOT SafeRTOS, NOT on-target, NOT WCET/footprint, "
              "NOT certification. The POSIX port's own thread plumbing uses host libc; the "
              "integration allocates nothing dynamically. Reference codec (not AtomBeam "
              "demo codec); non-FIPS demo keys.\",\n");
  std::printf("  \"frames\": %d,\n", gRun.received);
  std::printf("  \"gatedFrames\": %d,\n", gatedFrames);
  std::printf("  \"roundtripOk\": %d,\n", gRun.roundtripOk);
  std::printf("  \"verdicts\": { \"verified\": %d, \"caveated\": %d, \"rejected\": %d },\n",
              gRun.verified, gRun.caveated, gRun.rejected);
  std::printf("  \"negativeControls\": { \"tamperRejected\": %d, \"of\": %d },\n",
              gRun.tamperCaught, expTamper);
  std::printf("  \"latencyMicrosHostSim\": { \"min\": %llu, \"avg\": %llu, \"max\": %llu, "
              "\"note\": \"host wall-clock under the POSIX simulator; ordering/functional "
              "signal only, NOT a timing guarantee or WCET\" },\n",
              (unsigned long long)latMin, (unsigned long long)latAvg,
              (unsigned long long)latMax);
  std::printf("  \"checks\": [\n");
  auto emit = [&](const char* name, bool ok, const char* detail, bool last) {
    std::printf("    { \"name\": \"%s\", \"ok\": %s, \"detail\": \"%s\" }%s\n", name,
                ok ? "true" : "false", detail, last ? "" : ",");
  };
  char buf[256];
  std::snprintf(buf, sizeof buf,
                "static-allocation encoder+decoder tasks + static queue delivered all "
                "%d frames under the FreeRTOS scheduler (no kernel heap)", expFrames);
  emit("safertos_static_scheduler_pipeline", cDelivery, buf, false);
  std::snprintf(buf, sizeof buf,
                "all %d gated frames decoded bit-identical to source telemetry", gatedFrames);
  emit("safertos_telemetry_roundtrip_identical", cRoundtrip, buf, false);
  emit("safertos_edgegate_clean_verified", cVerified,
       "clean telemetry -> verdict=verified with valid CRTA", false);
  emit("safertos_edgegate_consistency_caveated", cCaveated,
       "supersonic-at-low-altitude -> verdict=caveated (soft)", false);
  emit("safertos_edgegate_range_rejected", cRejected,
       "speed out of range -> verdict=rejected (hard)", false);
  emit("safertos_corruption_rejected", cTamper,
       "negative control: tampered frame fails decode integrity check", false);
  emit("safertos_no_expectation_mismatch", cNoMismatch,
       "every frame matched its expected decode+verdict outcome", true);
  std::printf("  ],\n");
  std::printf("  \"overall\": \"%s\"\n", overall ? "pass" : "fail");
  std::printf("}\n");
  std::fflush(stdout);

  std::fprintf(stderr,
               "\nSafeRTOS-subset static-allocation demonstrator (POSIX simulator, build host)\n"
               "  backend        : %s\n"
               "  frames gated   : %d/%d roundtrip-identical (static queue, no kernel heap)\n"
               "  verdicts       : verified=%d caveated=%d rejected=%d\n"
               "  neg. controls  : tamper rejected %d/%d\n"
               "  host latency   : min=%lluus avg=%lluus max=%lluus (sim, not WCET)\n"
               "  RESULT         : %s\n",
               reference_codec_backend_name(), gRun.roundtripOk, gatedFrames, gRun.verified,
               gRun.caveated, gRun.rejected, gRun.tamperCaught, expTamper,
               (unsigned long long)latMin, (unsigned long long)latAvg,
               (unsigned long long)latMax, overall ? "PASS" : "FAIL");
  std::fflush(stderr);
  (void)&verdictName;  // available for diagnostics; keep referenced under -Werror

  // The POSIX port's vTaskEndScheduler teardown is unclean, so end with a
  // deterministic process exit code instead of tearing down the scheduler.
  std::exit(overall ? 0 : 1);
}

}  // namespace

// ---- FreeRTOS static-memory + safety hooks (C linkage) --------------------------
// configSUPPORT_STATIC_ALLOCATION requires the application to supply the idle
// task's memory. There is no heap: the kernel gets caller-owned storage.
extern "C" void vApplicationGetIdleTaskMemory(StaticTask_t** ppxIdleTaskTCBBuffer,
                                              StackType_t** ppxIdleTaskStackBuffer,
                                              configSTACK_DEPTH_TYPE* puxIdleTaskStackSize) {
  static StaticTask_t idleTcb;
  static StackType_t idleStack[configMINIMAL_STACK_SIZE];
  *ppxIdleTaskTCBBuffer = &idleTcb;
  *ppxIdleTaskStackBuffer = idleStack;
  *puxIdleTaskStackSize = configMINIMAL_STACK_SIZE;
}

extern "C" void vApplicationStackOverflowHook(TaskHandle_t task, char* name) {
  (void)task;
  (void)name;
  std::fprintf(stderr, "[FATAL] FreeRTOS stack overflow in task %s\n", name ? name : "?");
  std::fflush(stderr);
  std::exit(5);  // trap loudly; never silently continue
}

int main(void) {
  gQueue = xQueueCreateStatic(kQueueLength, sizeof(TeleMsg), gQueueStorage, &gQueueCb);
  configASSERT(gQueue != nullptr);
  xTaskCreateStatic(decoderTask, "decoder", kTaskStackWords, nullptr, 3,
                    gDecoderStack, &gDecoderTcb);
  xTaskCreateStatic(encoderTask, "encoder", kTaskStackWords, nullptr, 2,
                    gEncoderStack, &gEncoderTcb);
  vTaskStartScheduler();
  std::fprintf(stderr, "[FATAL] scheduler returned\n");
  return 6;  // only reached if the scheduler could not start
}
