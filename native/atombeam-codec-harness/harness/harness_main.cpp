// harness_main.cpp — HOSTED verification driver for the abcodec reference core.
//
// This program is allowed to use the C++ hosted library (vectors, iostream) — it is
// the test harness, not the portability boundary. It exercises the freestanding
// core (abcodec) and emits a machine-readable JSON result describing two gates:
//   * correctness  — primitive known-answer tests, round-trip identity, tamper
//                    detection, error-path coverage, AND edge-gate verdict tests
//                    that run the freestanding abgate core (host-injected crypto +
//                    math) on representative payloads and check the verdicts.
//   * portability  — RUNTIME portability properties of the core: determinism and
//                    output-bound conformance. (Static portability properties —
//                    freestanding compile, no-heap/no-OS symbols, for BOTH abcodec
//                    and abgate — are checked by tools/run_gate.sh and merged into
//                    the final gate report.)

#include "abcodec/abcodec.hpp"
#include "abgate/abgate.hpp"

#include <cmath>
#include <cstdint>
#include <cstddef>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

using abcodec::Status;
using std::size_t;
using std::uint8_t;
using std::uint32_t;
using std::uint64_t;

namespace {

// ---- Demonstration codebook (version 1) -----------------------------------
// Common byte patterns a telemetry/text stream might repeat. This is a sample
// codebook for the reference codec only — not AtomBeam's production codebook.
const uint8_t P00[] = {'t', 'h', 'e', ' '};
const uint8_t P01[] = {'0', '0', '0', '0'};
const uint8_t P02[] = {' ', ' ', ' ', ' '};
const uint8_t P03[] = {'\r', '\n'};
const uint8_t P04[] = {'"', ':', '"'};
const uint8_t P05[] = {'"', ',', '"'};
const uint8_t P06[] = {'t', 'r', 'u', 'e'};
const uint8_t P07[] = {'f', 'a', 'l', 's', 'e'};
const uint8_t P08[] = {'n', 'u', 'l', 'l'};
const uint8_t P09[] = {'0', 'x'};
const uint8_t P10[] = {'=', '=', '=', '='};
const uint8_t P11[] = {0xFF, 0xFF, 0xFF, 0xFF};
const uint8_t P12[] = {'l', 'a', 't', ':'};
const uint8_t P13[] = {'l', 'o', 'n', ':'};
const uint8_t P14[] = {'a', 'l', 't', ':'};
const uint8_t P15[] = {'I', 'D', '=', '0', 'x'};

const abcodec::CodebookEntry kEntries[] = {
    {P00, sizeof P00}, {P01, sizeof P01}, {P02, sizeof P02}, {P03, sizeof P03},
    {P04, sizeof P04}, {P05, sizeof P05}, {P06, sizeof P06}, {P07, sizeof P07},
    {P08, sizeof P08}, {P09, sizeof P09}, {P10, sizeof P10}, {P11, sizeof P11},
    {P12, sizeof P12}, {P13, sizeof P13}, {P14, sizeof P14}, {P15, sizeof P15},
};

const abcodec::Codebook kCodebook{
    kEntries, static_cast<uint16_t>(sizeof kEntries / sizeof kEntries[0]),
    abcodec::kCodebookVersion};

const uint8_t kDemoKey[] = {
    // Demonstration CRTA key — NOT a production / FIPS-managed secret.
    0xA1, 0xB2, 0xC3, 0xD4, 0xE5, 0xF6, 0x07, 0x18,
    0x29, 0x3A, 0x4B, 0x5C, 0x6D, 0x7E, 0x8F, 0x90};

// ---- Result collection -----------------------------------------------------

struct Check {
  std::string name;
  bool ok;
  std::string detail;
};

std::vector<Check> gCorrectness;
std::vector<Check> gPortability;

void add(std::vector<Check>& bucket, const std::string& name, bool ok,
         const std::string& detail) {
  bucket.push_back({name, ok, detail});
}

// ---- Helpers ---------------------------------------------------------------

std::string toHex(const uint8_t* p, size_t n) {
  static const char* h = "0123456789abcdef";
  std::string s;
  s.reserve(n * 2);
  for (size_t i = 0; i < n; ++i) {
    s.push_back(h[(p[i] >> 4) & 0xF]);
    s.push_back(h[p[i] & 0xF]);
  }
  return s;
}

std::string jsonEscape(const std::string& in) {
  std::string out;
  out.reserve(in.size() + 2);
  for (char c : in) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (static_cast<unsigned char>(c) < 0x20) {
          out += ' ';
        } else {
          out.push_back(c);
        }
    }
  }
  return out;
}

// Deterministic PRNG (xorshift64) — fuzz corpus is reproducible across runs/hosts.
struct Rng {
  uint64_t s;
  explicit Rng(uint64_t seed) : s(seed ? seed : 0x9E3779B97F4A7C15ULL) {}
  uint64_t next() {
    s ^= s << 13;
    s ^= s >> 7;
    s ^= s << 17;
    return s;
  }
  uint32_t u32() { return static_cast<uint32_t>(next() >> 32); }
};

// Round-trip a buffer; returns Status of decode (Ok means bit-identical).
Status roundTrip(const std::vector<uint8_t>& input, std::vector<uint8_t>& decoded,
                 std::vector<uint8_t>& frame) {
  frame.assign(abcodec::frameBound(input.size()) + 8, 0);
  size_t flen = 0;
  const Status es = abcodec::encodeFrame(
      input.empty() ? nullptr : input.data(), input.size(), frame.data(),
      frame.size(), &flen, kCodebook, kDemoKey, sizeof kDemoKey);
  if (es != Status::Ok) return es;
  frame.resize(flen);

  decoded.assign(input.size() + 8, 0);
  size_t dlen = 0;
  const Status ds = abcodec::decodeFrame(frame.data(), frame.size(), decoded.data(),
                                         decoded.size(), &dlen, kCodebook, kDemoKey,
                                         sizeof kDemoKey);
  if (ds != Status::Ok) return ds;
  decoded.resize(dlen);
  return Status::Ok;
}

bool roundTripIdentical(const std::vector<uint8_t>& input) {
  std::vector<uint8_t> decoded, frame;
  if (roundTrip(input, decoded, frame) != Status::Ok) return false;
  return decoded == input;
}

std::vector<uint8_t> fromStr(const char* s) {
  std::vector<uint8_t> v;
  for (const char* p = s; *p; ++p) v.push_back(static_cast<uint8_t>(*p));
  return v;
}

// ---- Correctness: known-answer tests for the integrity primitives ----------

void katPrimitives() {
  uint8_t d[32];
  abcodec::sha256(reinterpret_cast<const uint8_t*>("abc"), 3, d);
  add(gCorrectness, "kat_sha256_abc",
      toHex(d, 32) ==
          "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      "FIPS 180-4 SHA-256(\"abc\")");

  abcodec::sha256(nullptr, 0, d);
  add(gCorrectness, "kat_sha256_empty",
      toHex(d, 32) ==
          "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "SHA-256(\"\")");

  uint8_t key[20];
  for (int i = 0; i < 20; ++i) key[i] = 0x0b;
  abcodec::hmacSha256(key, 20, reinterpret_cast<const uint8_t*>("Hi There"), 8, d);
  add(gCorrectness, "kat_hmac_sha256_rfc4231_1",
      toHex(d, 32) ==
          "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
      "RFC 4231 HMAC-SHA256 test case 1");

  const uint32_t crc = abcodec::crc32(
      reinterpret_cast<const uint8_t*>("123456789"), 9);
  add(gCorrectness, "kat_crc32_check_value", crc == 0xCBF43926u,
      "CRC-32/ISO-HDLC check value");
}

// ---- Correctness: round trips ----------------------------------------------

void roundTrips() {
  add(gCorrectness, "roundtrip_empty", roundTripIdentical({}), "0-byte input");
  add(gCorrectness, "roundtrip_single_literal", roundTripIdentical({'Z'}),
      "1 literal byte");
  add(gCorrectness, "roundtrip_all_esc",
      roundTripIdentical(std::vector<uint8_t>(64, 0x00)),
      "64 ESC (0x00) bytes — exercises literal-escape path");

  std::string heavy;
  for (int i = 0; i < 40; ++i) heavy += "the 0000    true,\r\nID=0x";
  add(gCorrectness, "roundtrip_codebook_heavy", roundTripIdentical(fromStr(heavy.c_str())),
      "dense codebook hits");

  add(gCorrectness, "roundtrip_mixed_text",
      roundTripIdentical(fromStr(
          "{\"lat\":\"37.7\",\"lon\":\"-122.4\",\"alt:\":\"0000\",\"ok\":true}")),
      "JSON-like telemetry");

  std::vector<uint8_t> allbytes;
  for (int i = 0; i < 256; ++i) allbytes.push_back(static_cast<uint8_t>(i));
  add(gCorrectness, "roundtrip_all_byte_values", roundTripIdentical(allbytes),
      "every byte value 0x00..0xFF");
}

// ---- Correctness: tamper + error-path coverage -----------------------------

void tamperAndErrors() {
  const std::vector<uint8_t> input =
      fromStr("the quick brown fox 0000 true,\r\nID=0x2AF");
  std::vector<uint8_t> frame(abcodec::frameBound(input.size()) + 8, 0);
  size_t flen = 0;
  abcodec::encodeFrame(input.data(), input.size(), frame.data(), frame.size(),
                       &flen, kCodebook, kDemoKey, sizeof kDemoKey);
  frame.resize(flen);
  std::vector<uint8_t> out(input.size() + 8, 0);
  size_t olen = 0;

  // Flip a payload byte → CRC and/or CRTA must reject.
  {
    auto t = frame;
    t[abcodec::kHeaderLen + 1] ^= 0x01;
    const Status s = abcodec::decodeFrame(t.data(), t.size(), out.data(), out.size(),
                                          &olen, kCodebook, kDemoKey, sizeof kDemoKey);
    add(gCorrectness, "tamper_payload_rejected",
        s == Status::CrcMismatch || s == Status::CrtaMismatch ||
            s == Status::CodebookInvalid || s == Status::LengthMismatch ||
            s == Status::Truncated,
        std::string("decode = ") + abcodec::statusName(s));
  }
  // Corrupt magic → BadMagic.
  {
    auto t = frame;
    t[0] ^= 0xFF;
    const Status s = abcodec::decodeFrame(t.data(), t.size(), out.data(), out.size(),
                                          &olen, kCodebook, kDemoKey, sizeof kDemoKey);
    add(gCorrectness, "tamper_magic_rejected", s == Status::BadMagic,
        std::string("decode = ") + abcodec::statusName(s));
  }
  // Corrupt version → VersionMismatch.
  {
    auto t = frame;
    t[4] = 0x09;
    const Status s = abcodec::decodeFrame(t.data(), t.size(), out.data(), out.size(),
                                          &olen, kCodebook, kDemoKey, sizeof kDemoKey);
    add(gCorrectness, "tamper_version_rejected", s == Status::VersionMismatch,
        std::string("decode = ") + abcodec::statusName(s));
  }
  // Truncate → Truncated.
  {
    auto t = frame;
    t.resize(t.size() - 1);
    const Status s = abcodec::decodeFrame(t.data(), t.size(), out.data(), out.size(),
                                          &olen, kCodebook, kDemoKey, sizeof kDemoKey);
    add(gCorrectness, "tamper_truncation_rejected", s == Status::Truncated,
        std::string("decode = ") + abcodec::statusName(s));
  }
  // Wrong CRTA key → CrtaMismatch (CRC still matches, so this isolates the tag).
  {
    uint8_t wrong[sizeof kDemoKey];
    for (size_t i = 0; i < sizeof wrong; ++i) wrong[i] = kDemoKey[i] ^ 0x55;
    const Status s = abcodec::decodeFrame(frame.data(), frame.size(), out.data(),
                                          out.size(), &olen, kCodebook, wrong,
                                          sizeof wrong);
    add(gCorrectness, "wrong_crta_key_rejected", s == Status::CrtaMismatch,
        std::string("decode = ") + abcodec::statusName(s));
  }
  // Output buffer too small → OutputTooSmall (no overflow, no allocation).
  {
    uint8_t tiny[4];
    size_t tl = 0;
    const Status s = abcodec::encodeFrame(input.data(), input.size(), tiny,
                                          sizeof tiny, &tl, kCodebook, kDemoKey,
                                          sizeof kDemoKey);
    add(gCorrectness, "output_too_small_rejected", s == Status::OutputTooSmall,
        std::string("encode = ") + abcodec::statusName(s));
  }
  // Invalid codebook (zero-length entry) → CodebookInvalid.
  {
    const uint8_t one[] = {'x'};
    abcodec::CodebookEntry bad[] = {{one, 0}};
    abcodec::Codebook badcb{bad, 1, abcodec::kCodebookVersion};
    size_t tl = 0;
    std::vector<uint8_t> fr(64, 0);
    const Status s = abcodec::encodeFrame(input.data(), input.size(), fr.data(),
                                          fr.size(), &tl, badcb, kDemoKey,
                                          sizeof kDemoKey);
    add(gCorrectness, "codebook_invalid_rejected", s == Status::CodebookInvalid,
        std::string("encode = ") + abcodec::statusName(s));
  }
}

// ---- Correctness: edge-gate verdict tests (runs the freestanding abgate) ----
//
// We drive the SAME freestanding abgate core that run_gate.sh compiles under the
// strict boundary, supplying its injected crypto (the codec's SHA-256/HMAC) and
// math (host libm) vtables. Each scenario checks that the verdict rule + VTS behave
// as the TS edge verifier specifies. Honest scope: build-host execution only.

// Host-injected vtable thunks (noexcept to match the abgate vtable signatures).
void hostSha256(const uint8_t* d, size_t n, uint8_t out[32]) noexcept {
  abcodec::sha256(d, n, out);
}
bool hostHmac(const uint8_t* k, size_t kl, const uint8_t* m, size_t ml,
              uint8_t out[32]) noexcept {
  abcodec::hmacSha256(k, kl, m, ml, out);
  return true;
}
double hostLn(double x) noexcept { return std::log(x); }
double hostExp(double x) noexcept { return std::exp(x); }

// CRTA preimage — MUST mirror abgate.cpp's checkCodewordRoundtrip layout:
//   codebookId 0x1F codebookVersion 0x1F bits 0x1F sequence(8 LE).
// If the two ever drift, the valid-CRTA scenario below fails loudly (a guard).
void crtaPreimage(std::vector<uint8_t>& m, const char* cbId, const char* cbVer,
                  const uint8_t* bits, size_t bitsLen, uint64_t seq) {
  auto app = [&](const char* s) {
    for (const char* p = s; *p; ++p) m.push_back(static_cast<uint8_t>(*p));
  };
  app(cbId); m.push_back(0x1F);
  app(cbVer); m.push_back(0x1F);
  for (size_t i = 0; i < bitsLen; ++i) m.push_back(bits[i]);
  m.push_back(0x1F);
  for (int i = 0; i < 8; ++i) m.push_back(static_cast<uint8_t>((seq >> (i * 8)) & 0xFF));
}

bool hostResolve(void* ctx, const char* keyId, const uint8_t** keyOut,
                 size_t* keyLenOut) noexcept {
  (void)ctx;
  // Single demonstration per-link key. Unknown ids fail to resolve (→ soft skip).
  bool match = keyId && keyId[0] == 'l';  // "link-key-1"
  for (const char* a = "link-key-1", *b = keyId ? keyId : ""; match; ++a, ++b) {
    if (*a != *b) { match = false; break; }
    if (*a == '\0') break;
  }
  if (!match) return false;
  *keyOut = kDemoKey;
  *keyLenOut = sizeof kDemoKey;
  return true;
}

abgate::FieldView ffNum(const char* k, double v) {
  abgate::FieldView f{};
  f.key = k;
  f.type = abgate::FieldType::F64;
  f.f64 = v;
  return f;
}
abgate::FieldView ffBytes(const char* k, const uint8_t* d, size_t n) {
  abgate::FieldView f{};
  f.key = k;
  f.type = abgate::FieldType::Bytes;
  f.data = d;
  f.len = n;
  return f;
}

const char* verdictName(abgate::Verdict v) {
  switch (v) {
    case abgate::Verdict::Verified: return "verified";
    case abgate::Verdict::Caveated: return "caveated";
    case abgate::Verdict::Rejected: return "rejected";
  }
  return "?";
}

void edgeGateTests() {
  using abgate::FieldType;
  using abgate::PredOp;
  using abgate::Severity;

  // --- Node acceptance config (the local registry; mirrors registry.ts) ---
  static const abgate::FieldSpec kFields[] = {
      {"altM", FieldType::F64, true, 0.0, true, 20000.0, Severity::Hard},
      {"speedMps", FieldType::F64, true, 0.0, true, 1200.0, Severity::Hard},
      {"batteryPct", FieldType::F64, true, 0.0, true, 100.0, Severity::Soft},
      {"checksum", FieldType::Bytes, false, 0.0, false, 0.0, Severity::Hard},
  };
  static const char* const kRequired[] = {"altM", "speedMps"};
  static const abgate::ConsistencyRule kRules[] = {
      {"consistency.supersonic-lowalt", Severity::Soft,
       {"speedMps", PredOp::Gt, 600.0}, {"altM", PredOp::Gte, 1000.0}},
  };
  static const abgate::SchemaSpec kSchemas[] = {
      {"track", kFields, 4, kRequired, 2, true, 16, 64, kRules, 1},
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
  for (size_t i = 0; i < cfg.vts.weightCount; ++i) {
    size_t j = 0;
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

  auto base = [](abgate::PayloadView& in) {
    in.payloadId = "pl-0001";
    in.codebookId = "cb-link16";
    in.codebookVersion = "1.0.0";
    in.sourceNode = "node-7";
    in.schemaId = "track";
    in.decodedAtUnixMicros = 1700000000000000ULL;
    in.decodedBytes = 32;
    in.codeword = nullptr;
  };

  struct Outcome {
    abgate::Status st;
    abgate::Verdict v;
    int conf;
    std::string digest;
    std::string rid;
  };
  auto run = [&](const abgate::PayloadView& in) -> Outcome {
    abgate::Receipt r{};
    abgate::Timing t{};
    const abgate::Status st = abgate::verify(in, cfg, r, t);
    return {st, r.verdict, static_cast<int>(r.confidence), toHex(r.digest, 32),
            std::string(r.receiptId)};
  };

  int confClean = 0, confDrift = 0, confInjection = 0;

  // 1) Clean payload WITH a valid CRTA → Verified.
  {
    const uint8_t bits[] = {0xDE, 0xAD, 0xBE, 0xEF};
    std::vector<uint8_t> pre;
    crtaPreimage(pre, "cb-link16", "1.0.0", bits, sizeof bits, 42);
    uint8_t tag[32];
    abcodec::hmacSha256(kDemoKey, sizeof kDemoKey, pre.data(), pre.size(), tag);
    abgate::CodewordView cw{};
    cw.keyId = "link-key-1";
    cw.bits = bits;
    cw.bitsLen = sizeof bits;
    cw.sequence = 42;
    for (int i = 0; i < 32; ++i) cw.tag[i] = tag[i];

    abgate::FieldView fs[] = {ffNum("altM", 10000.0), ffNum("speedMps", 250.0),
                              ffNum("batteryPct", 80.0)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 3;
    in.codeword = &cw;
    const Outcome o = run(in);
    confClean = o.conf;
    add(gCorrectness, "edgegate_clean_verified",
        o.st == abgate::Status::Ok && o.v == abgate::Verdict::Verified,
        std::string("status=") + abgate::statusName(o.st) + " verdict=" +
            verdictName(o.v) + " confidence=" + std::to_string(o.conf));

    const Outcome o2 = run(in);  // determinism: identical receipt (modulo timing)
    add(gCorrectness, "edgegate_determinism",
        o2.digest == o.digest && o2.rid == o.rid && o2.conf == o.conf,
        std::string("digest+receiptId+confidence stable across calls; digest=") +
            o.digest.substr(0, 16) + "…");
  }

  // 2) Stale codebook version (not in accept-set) → soft → Caveated.
  {
    abgate::FieldView fs[] = {ffNum("altM", 10000.0), ffNum("speedMps", 250.0),
                              ffNum("batteryPct", 80.0)};
    abgate::PayloadView in{};
    base(in);
    in.codebookVersion = "9.9.9";
    in.fields = fs;
    in.fieldCount = 3;
    const Outcome o = run(in);
    confDrift = o.conf;
    add(gCorrectness, "edgegate_stale_codebook_caveated",
        o.v == abgate::Verdict::Caveated,
        std::string("verdict=") + verdictName(o.v) + " confidence=" +
            std::to_string(o.conf));
  }

  // 3) Silent corruption: a present-but-wrong self-checksum → hard → Rejected.
  {
    uint8_t badsum[64];
    for (int i = 0; i < 64; ++i) badsum[i] = static_cast<uint8_t>('a');
    abgate::FieldView fs[] = {ffNum("altM", 10000.0), ffNum("speedMps", 250.0),
                              ffBytes("checksum", badsum, 64)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 3;
    const Outcome o = run(in);
    add(gCorrectness, "edgegate_corruption_rejected",
        o.v == abgate::Verdict::Rejected,
        std::string("verdict=") + verdictName(o.v));
  }

  // 4) Codeword injection: physically impossible value out of range → Rejected.
  {
    abgate::FieldView fs[] = {ffNum("altM", 500.0), ffNum("speedMps", 5000.0)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 2;
    const Outcome o = run(in);
    confInjection = o.conf;
    add(gCorrectness, "edgegate_injection_rejected",
        o.v == abgate::Verdict::Rejected,
        std::string("verdict=") + verdictName(o.v) + " confidence=" +
            std::to_string(o.conf));
  }

  // 5) Cross-field incoherence: supersonic at low altitude → soft → Caveated.
  {
    abgate::FieldView fs[] = {ffNum("altM", 200.0), ffNum("speedMps", 700.0),
                              ffNum("batteryPct", 90.0)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 3;
    const Outcome o = run(in);
    add(gCorrectness, "edgegate_incoherence_caveated",
        o.v == abgate::Verdict::Caveated,
        std::string("verdict=") + verdictName(o.v));
  }

  // 6) Forged codeword: CRTA tag does not recompute → hard → Rejected.
  {
    const uint8_t bits[] = {0xDE, 0xAD, 0xBE, 0xEF};
    std::vector<uint8_t> pre;
    crtaPreimage(pre, "cb-link16", "1.0.0", bits, sizeof bits, 42);
    uint8_t tag[32];
    abcodec::hmacSha256(kDemoKey, sizeof kDemoKey, pre.data(), pre.size(), tag);
    tag[0] ^= 0x01;  // single-bit forgery
    abgate::CodewordView cw{};
    cw.keyId = "link-key-1";
    cw.bits = bits;
    cw.bitsLen = sizeof bits;
    cw.sequence = 42;
    for (int i = 0; i < 32; ++i) cw.tag[i] = tag[i];

    abgate::FieldView fs[] = {ffNum("altM", 10000.0), ffNum("speedMps", 250.0)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 2;
    in.codeword = &cw;
    const Outcome o = run(in);
    add(gCorrectness, "edgegate_forged_codeword_rejected",
        o.v == abgate::Verdict::Rejected,
        std::string("verdict=") + verdictName(o.v));
  }

  // 7) VTS ordering: clean > caveated(soft) > rejected(hard). Severity gating
  //    falls out of the weighted-geometric-mean math, it is not a post-hoc clamp.
  add(gCorrectness, "edgegate_confidence_ordering",
      confClean > confDrift && confDrift > confInjection,
      "clean=" + std::to_string(confClean) + " > stale=" +
          std::to_string(confDrift) + " > injection=" +
          std::to_string(confInjection));

  // 8) Fail-closed: missing injected crypto → NoCrypto, receipt untouched.
  {
    abgate::FieldView fs[] = {ffNum("altM", 10000.0), ffNum("speedMps", 250.0)};
    abgate::PayloadView in{};
    base(in);
    in.fields = fs;
    in.fieldCount = 2;
    abgate::Config bad = cfg;
    bad.crypto.sha256 = nullptr;
    abgate::Receipt r{};
    abgate::Timing t{};
    const abgate::Status st = abgate::verify(in, bad, r, t);
    add(gCorrectness, "edgegate_failclosed_nocrypto",
        st == abgate::Status::NoCrypto,
        std::string("status=") + abgate::statusName(st));
  }
}

// ---- Correctness + portability: deterministic fuzz -------------------------

void fuzzCorpus(std::vector<std::vector<uint8_t>>& corpus) {
  Rng rng(0xA70B17E5C0DEC0DEULL);
  const int kIters = 3000;
  for (int it = 0; it < kIters; ++it) {
    const uint32_t n = rng.u32() % 4097u; // 0..4096
    std::vector<uint8_t> v;
    v.reserve(n);
    for (uint32_t i = 0; i < n; ++i) {
      const uint32_t r = rng.u32();
      // Bias toward 0x00, codebook patterns, and ASCII to exercise all paths.
      if ((r & 7u) == 0u) {
        v.push_back(0x00);
      } else if ((r & 7u) == 1u) {
        const uint8_t e = static_cast<uint8_t>(r % kCodebook.count);
        for (uint8_t k = 0; k < kEntries[e].len && v.size() < n; ++k) {
          v.push_back(kEntries[e].bytes[k]);
        }
      } else {
        v.push_back(static_cast<uint8_t>(0x20 + (r % 0x5F)));
      }
    }
    v.resize(n);
    corpus.push_back(std::move(v));
  }
}

void runFuzzCorrectness(const std::vector<std::vector<uint8_t>>& corpus) {
  size_t failed = 0;
  size_t firstFail = 0;
  for (size_t i = 0; i < corpus.size(); ++i) {
    if (!roundTripIdentical(corpus[i])) {
      if (failed == 0) firstFail = i;
      ++failed;
    }
  }
  add(gCorrectness, "fuzz_roundtrip_identity", failed == 0,
      std::to_string(corpus.size()) + " deterministic cases; failures=" +
          std::to_string(failed) +
          (failed ? (" first@" + std::to_string(firstFail)) : ""));
}

void runPortability(const std::vector<std::vector<uint8_t>>& corpus) {
  // Determinism: encoding the same input twice yields byte-identical frames.
  size_t encNondet = 0, decNondet = 0, boundViol = 0;
  for (const auto& input : corpus) {
    std::vector<uint8_t> f1(abcodec::frameBound(input.size()) + 8, 0);
    std::vector<uint8_t> f2(abcodec::frameBound(input.size()) + 8, 0);
    size_t l1 = 0, l2 = 0;
    const uint8_t* ip = input.empty() ? nullptr : input.data();
    abcodec::encodeFrame(ip, input.size(), f1.data(), f1.size(), &l1, kCodebook,
                         kDemoKey, sizeof kDemoKey);
    abcodec::encodeFrame(ip, input.size(), f2.data(), f2.size(), &l2, kCodebook,
                         kDemoKey, sizeof kDemoKey);
    f1.resize(l1);
    f2.resize(l2);
    if (f1 != f2) ++encNondet;
    if (l1 > abcodec::frameBound(input.size())) ++boundViol;

    std::vector<uint8_t> d1(input.size() + 8, 0), d2(input.size() + 8, 0);
    size_t dl1 = 0, dl2 = 0;
    abcodec::decodeFrame(f1.data(), f1.size(), d1.data(), d1.size(), &dl1, kCodebook,
                         kDemoKey, sizeof kDemoKey);
    abcodec::decodeFrame(f1.data(), f1.size(), d2.data(), d2.size(), &dl2, kCodebook,
                         kDemoKey, sizeof kDemoKey);
    d1.resize(dl1);
    d2.resize(dl2);
    if (d1 != d2) ++decNondet;
  }
  add(gPortability, "determinism_encode", encNondet == 0,
      "identical frames across repeated encodes; mismatches=" +
          std::to_string(encNondet));
  add(gPortability, "determinism_decode", decNondet == 0,
      "identical decodes across repeated decodes; mismatches=" +
          std::to_string(decNondet));
  add(gPortability, "output_bound_conformance", boundViol == 0,
      "frame length <= frameBound(inLen) for all cases; violations=" +
          std::to_string(boundViol));
}

// ---- JSON emission ---------------------------------------------------------

void emitChecks(std::ostream& os, const std::vector<Check>& v) {
  for (size_t i = 0; i < v.size(); ++i) {
    os << "      {\"name\":\"" << jsonEscape(v[i].name) << "\",\"ok\":"
       << (v[i].ok ? "true" : "false") << ",\"detail\":\""
       << jsonEscape(v[i].detail) << "\"}" << (i + 1 < v.size() ? "," : "") << "\n";
  }
}

size_t countFails(const std::vector<Check>& v) {
  size_t f = 0;
  for (const auto& c : v) {
    if (!c.ok) ++f;
  }
  return f;
}

void emit(std::ostream& os) {
  const size_t cFail = countFails(gCorrectness);
  const size_t pFail = countFails(gPortability);
  const bool ok = (cFail == 0) && (pFail == 0);
  os << "{\n";
  os << "  \"harness\": \"abcodec-harness\",\n";
  os << "  \"codebookVersion\": " << abcodec::kCodebookVersion << ",\n";
  os << "  \"gates\": {\n";
  os << "    \"correctness\": {\n";
  os << "      \"total\": " << gCorrectness.size() << ", \"failed\": " << cFail
     << ", \"checks\": [\n";
  emitChecks(os, gCorrectness);
  os << "      ]\n    },\n";
  os << "    \"portability_runtime\": {\n";
  os << "      \"total\": " << gPortability.size() << ", \"failed\": " << pFail
     << ", \"checks\": [\n";
  emitChecks(os, gPortability);
  os << "      ]\n    }\n";
  os << "  },\n";
  os << "  \"harnessOverall\": \"" << (ok ? "pass" : "fail") << "\"\n";
  os << "}\n";
}

} // namespace

int main() {
  katPrimitives();
  roundTrips();
  tamperAndErrors();
  edgeGateTests();

  std::vector<std::vector<uint8_t>> corpus;
  fuzzCorpus(corpus);
  runFuzzCorrectness(corpus);
  runPortability(corpus);

  emit(std::cout);
  std::ofstream f("build/harness.json");
  if (f) emit(f);

  return (countFails(gCorrectness) == 0 && countFails(gPortability) == 0) ? 0 : 1;
}
