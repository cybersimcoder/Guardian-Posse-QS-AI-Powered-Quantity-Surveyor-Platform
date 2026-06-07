// harness_main.cpp — HOSTED verification driver for the abcodec reference core.
//
// This program is allowed to use the C++ hosted library (vectors, iostream) — it is
// the test harness, not the portability boundary. It exercises the freestanding
// core (abcodec) and emits a machine-readable JSON result describing two gates:
//   * correctness  — primitive known-answer tests, round-trip identity, tamper
//                    detection, and error-path coverage.
//   * portability  — RUNTIME portability properties of the core: determinism and
//                    output-bound conformance. (Static portability properties —
//                    freestanding compile, no-heap/no-OS symbols — are checked by
//                    tools/run_gate.sh and merged into the final gate report.)

#include "abcodec/abcodec.hpp"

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

  std::vector<std::vector<uint8_t>> corpus;
  fuzzCorpus(corpus);
  runFuzzCorrectness(corpus);
  runPortability(corpus);

  emit(std::cout);
  std::ofstream f("build/harness.json");
  if (f) emit(f);

  return (countFails(gCorrectness) == 0 && countFails(gPortability) == 0) ? 0 : 1;
}
