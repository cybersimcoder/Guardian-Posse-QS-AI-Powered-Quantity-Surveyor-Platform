// abcodec.hpp — Portable reference codec core for the AtomBeam verification harness.
//
// SCOPE / HONESTY (read this first):
//   * This is a REFERENCE / demonstration codec. It is NOT AtomBeam's proprietary
//     production codec. It exists to exercise the verification harness end to end.
//   * This translation unit is the OS-INDEPENDENT PORTABILITY BOUNDARY: it depends
//     only on the freestanding C++ headers <cstdint> and <cstddef>, performs no
//     dynamic allocation, takes no locks, opens no files, and calls no OS service.
//   * The CRTA tag uses HMAC-SHA256 with a caller-supplied DEMONSTRATION key. It is
//     a non-FIPS software implementation; it proves bit-identical round trips and
//     content/codebook binding, not certified cryptographic assurance.
//
// The harness driver (harness/) is a HOSTED program (it uses iostream to report).
// Only THIS core is compiled under freestanding strict-conformance flags.

#ifndef ABCODEC_ABCODEC_HPP
#define ABCODEC_ABCODEC_HPP

#include <cstddef>
#include <cstdint>

namespace abcodec {

// Frame magic: ASCII "ABC1".
inline constexpr std::uint32_t kMagic = 0x41424331u;
inline constexpr std::uint16_t kCodebookVersion = 1u;

// Limits.
inline constexpr std::uint16_t kMaxCodebookEntries = 255u; // index 1..255 in stream
inline constexpr std::uint8_t kMaxPatternLen = 64u;

// Frame layout (little-endian):
//   [0]  u32 magic
//   [4]  u16 codebookVersion
//   [6]  u16 reserved (0)
//   [8]  u32 origLen
//   [12] u32 payloadLen
//   [16] u32 crc32(orig)
//   [20] payload[payloadLen]
//   [20 + payloadLen] u8[32] crtaTag = HMAC-SHA256(key, header[0..20) || orig)
inline constexpr std::size_t kHeaderLen = 20u;
inline constexpr std::size_t kTagLen = 32u;
inline constexpr std::size_t kFrameOverhead = kHeaderLen + kTagLen; // 52

enum class Status : int {
  Ok = 0,
  OutputTooSmall = 1, // caller buffer cannot hold the result
  Truncated = 2,      // input frame / stream ended early
  BadMagic = 3,
  VersionMismatch = 4,
  CrcMismatch = 5,
  CrtaMismatch = 6,
  BadArgument = 7,
  CodebookInvalid = 8,
  LengthMismatch = 9, // decoded length != declared origLen
};

const char* statusName(Status s) noexcept;

struct CodebookEntry {
  const std::uint8_t* bytes;
  std::uint8_t len;
};

struct Codebook {
  const CodebookEntry* entries;
  std::uint16_t count;
  std::uint16_t version;
};

// Returns false (and reports the offending index via *badIndex when non-null) if
// any entry is empty, longer than kMaxPatternLen, or null; or count is out of range.
bool codebookValid(const Codebook& cb, std::uint16_t* badIndex) noexcept;

// ---- Integrity primitives (freestanding, no tables / no statics / no heap) ----

// CRC32 (IEEE 802.3, reflected, poly 0xEDB88320), computed bitwise.
std::uint32_t crc32(const std::uint8_t* data, std::size_t len) noexcept;

// SHA-256 (FIPS 180-4) one-shot.
void sha256(const std::uint8_t* data, std::size_t len, std::uint8_t out[32]) noexcept;

// HMAC-SHA256 (RFC 2104).
void hmacSha256(const std::uint8_t* key, std::size_t keyLen,
                const std::uint8_t* msg, std::size_t msgLen,
                std::uint8_t out[32]) noexcept;

// ---- Bounds (compile-time) ----

// Worst case: every input byte is the ESC byte (0x00) and doubles in the stream.
constexpr std::size_t payloadBound(std::size_t inLen) noexcept { return inLen * 2u; }
constexpr std::size_t frameBound(std::size_t inLen) noexcept {
  return payloadBound(inLen) + kFrameOverhead;
}

// ---- Frame codec ----

// Encode raw bytes into a self-describing frame. Greedy longest-match against the
// codebook; output is bounded by frameBound(inLen). Deterministic for fixed input
// + fixed codebook. Never allocates.
Status encodeFrame(const std::uint8_t* in, std::size_t inLen,
                   std::uint8_t* out, std::size_t outCap, std::size_t* outLen,
                   const Codebook& cb,
                   const std::uint8_t* crtaKey, std::size_t crtaKeyLen) noexcept;

// Decode a frame and verify CRC32 + CRTA. On Status::Ok the output is a
// bit-identical copy of the bytes originally encoded. Never allocates.
Status decodeFrame(const std::uint8_t* in, std::size_t inLen,
                   std::uint8_t* out, std::size_t outCap, std::size_t* outLen,
                   const Codebook& cb,
                   const std::uint8_t* crtaKey, std::size_t crtaKeyLen) noexcept;

} // namespace abcodec

#endif // ABCODEC_ABCODEC_HPP
