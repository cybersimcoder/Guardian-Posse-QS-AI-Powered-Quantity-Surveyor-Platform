// reference_codec.cpp — REFERENCE implementation of the codec adapter seam.
//
// This resolves the C ABI in include/reference_codec.h onto the in-repo reference
// codec (abcodec). It is the DEFAULT backend and the drop-in point: to integrate a
// delivered codec SDK, replace this translation unit with one that implements the
// same reference_codec_* functions against the SDK, and relink. Nothing else in the
// FreeRTOS layer changes.
//
// HONESTY:
//   * abcodec is a REFERENCE codec, not a delivered production codec.
//   * The codebook and the CRTA key below are DEMONSTRATION, non-FIPS material. They
//     live HERE, in the integration/backend layer — never inside the freestanding
//     codec core (src/abcodec.cpp), which takes them as parameters.
//   * The freestanding codec core is used UNMODIFIED through its public header.

#include "reference_codec.h"

#include "abcodec/abcodec.hpp"

namespace {

// ---- Demonstration codebook (integration-layer config, not core state) ----------
// Tokens biased toward compact telemetry text so the reference codec exercises real
// codebook hits. This is a demo dictionary, not a tuned production codebook.
const std::uint8_t P00[] = {'{', '"'};
const std::uint8_t P01[] = {'"', ':'};
const std::uint8_t P02[] = {'"', ',', '"'};
const std::uint8_t P03[] = {'"', '}'};
const std::uint8_t P04[] = {'s', 'e', 'q'};
const std::uint8_t P05[] = {'a', 'l', 't', 'M'};
const std::uint8_t P06[] = {'s', 'p', 'e', 'e', 'd', 'M', 'p', 's'};
const std::uint8_t P07[] = {'b', 'a', 't', 't', 'P', 'c', 't'};
const std::uint8_t P08[] = {'h', 'd', 'g', 'D', 'e', 'g'};
const std::uint8_t P09[] = {'0', '0', '0'};
const std::uint8_t P10[] = {'.', '0'};
const std::uint8_t P11[] = {'-'};

const abcodec::CodebookEntry kEntries[] = {
    {P00, sizeof P00}, {P01, sizeof P01}, {P02, sizeof P02}, {P03, sizeof P03},
    {P04, sizeof P04}, {P05, sizeof P05}, {P06, sizeof P06}, {P07, sizeof P07},
    {P08, sizeof P08}, {P09, sizeof P09}, {P10, sizeof P10}, {P11, sizeof P11},
};

const abcodec::Codebook kCodebook{
    kEntries, static_cast<std::uint16_t>(sizeof kEntries / sizeof kEntries[0]),
    abcodec::kCodebookVersion};

// Demonstration CRTA key for the codec's frame tag — NOT a production / FIPS secret.
const std::uint8_t kFrameKey[] = {
    0x52, 0x45, 0x46, 0x43, 0x4F, 0x44, 0x45, 0x2D,  // "REFCODE-"
    0x52, 0x45, 0x46, 0x2D, 0x44, 0x45, 0x4D, 0x4F}; // "REF-DEMO"

reference_codec_status_t mapStatus(abcodec::Status s) {
  return static_cast<reference_codec_status_t>(static_cast<int>(s));
}

}  // namespace

extern "C" {

const char *reference_codec_backend_name(void) {
  return "reference-abcodec (in-repo demo codec; not production)";
}

const char *reference_codec_status_name(reference_codec_status_t s) {
  return abcodec::statusName(static_cast<abcodec::Status>(static_cast<int>(s)));
}

size_t reference_codec_frame_bound(size_t in_len) { return abcodec::frameBound(in_len); }

reference_codec_status_t reference_codec_encode(const uint8_t *in, size_t in_len,
                                                uint8_t *out, size_t out_cap,
                                                size_t *out_len) {
  std::size_t produced = 0;
  const abcodec::Status st = abcodec::encodeFrame(
      in, in_len, out, out_cap, &produced, kCodebook, kFrameKey, sizeof kFrameKey);
  if (st == abcodec::Status::Ok && out_len) *out_len = produced;
  return mapStatus(st);
}

reference_codec_status_t reference_codec_decode(const uint8_t *in, size_t in_len,
                                                uint8_t *out, size_t out_cap,
                                                size_t *out_len) {
  std::size_t produced = 0;
  const abcodec::Status st = abcodec::decodeFrame(
      in, in_len, out, out_cap, &produced, kCodebook, kFrameKey, sizeof kFrameKey);
  if (st == abcodec::Status::Ok && out_len) *out_len = produced;
  return mapStatus(st);
}

}  // extern "C"