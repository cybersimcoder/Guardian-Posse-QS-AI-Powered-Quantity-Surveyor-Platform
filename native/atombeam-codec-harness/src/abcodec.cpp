// abcodec.cpp — implementation of the freestanding reference codec core.
// Depends only on <cstdint>/<cstddef> (via the header). No heap, no OS, no statics
// with dynamic init, no exceptions, no RTTI. See abcodec.hpp for the honesty scope.

#include "abcodec/abcodec.hpp"

namespace abcodec {

namespace {

constexpr std::uint8_t kEsc = 0x00u; // escape marker in the codeword stream

// Local byte helpers (avoid relying on libc memcpy/memcmp at the boundary).
void copyBytes(std::uint8_t* dst, const std::uint8_t* src, std::size_t n) noexcept {
  for (std::size_t i = 0; i < n; ++i) dst[i] = src[i];
}

bool equalBytes(const std::uint8_t* a, const std::uint8_t* b, std::size_t n) noexcept {
  for (std::size_t i = 0; i < n; ++i) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

// Constant-time-ish 32-byte tag compare (no early exit on first mismatch).
bool tagEqual(const std::uint8_t* a, const std::uint8_t* b) noexcept {
  std::uint8_t diff = 0u;
  for (std::size_t i = 0; i < kTagLen; ++i) {
    diff = static_cast<std::uint8_t>(diff | (a[i] ^ b[i]));
  }
  return diff == 0u;
}

void putU16(std::uint8_t* p, std::uint16_t v) noexcept {
  p[0] = static_cast<std::uint8_t>(v & 0xFFu);
  p[1] = static_cast<std::uint8_t>((v >> 8) & 0xFFu);
}

void putU32(std::uint8_t* p, std::uint32_t v) noexcept {
  p[0] = static_cast<std::uint8_t>(v & 0xFFu);
  p[1] = static_cast<std::uint8_t>((v >> 8) & 0xFFu);
  p[2] = static_cast<std::uint8_t>((v >> 16) & 0xFFu);
  p[3] = static_cast<std::uint8_t>((v >> 24) & 0xFFu);
}

std::uint16_t getU16(const std::uint8_t* p) noexcept {
  return static_cast<std::uint16_t>(static_cast<std::uint16_t>(p[0]) |
                                    static_cast<std::uint16_t>(p[1] << 8));
}

std::uint32_t getU32(const std::uint8_t* p) noexcept {
  return static_cast<std::uint32_t>(p[0]) |
         (static_cast<std::uint32_t>(p[1]) << 8) |
         (static_cast<std::uint32_t>(p[2]) << 16) |
         (static_cast<std::uint32_t>(p[3]) << 24);
}

// ---- SHA-256 (FIPS 180-4) ----

struct Sha256Ctx {
  std::uint32_t h[8];
  std::uint8_t block[64];
  std::uint64_t total; // total message bytes
  std::size_t blen;    // bytes buffered in block
};

inline std::uint32_t ror(std::uint32_t x, std::uint32_t n) noexcept {
  return (x >> n) | (x << (32u - n));
}

void sha256Init(Sha256Ctx& c) noexcept {
  c.h[0] = 0x6a09e667u; c.h[1] = 0xbb67ae85u; c.h[2] = 0x3c6ef372u; c.h[3] = 0xa54ff53au;
  c.h[4] = 0x510e527fu; c.h[5] = 0x9b05688cu; c.h[6] = 0x1f83d9abu; c.h[7] = 0x5be0cd19u;
  c.total = 0u;
  c.blen = 0u;
}

void sha256Block(Sha256Ctx& c, const std::uint8_t* p) noexcept {
  static const std::uint32_t K[64] = {
    0x428a2f98u,0x71374491u,0xb5c0fbcfu,0xe9b5dba5u,0x3956c25bu,0x59f111f1u,0x923f82a4u,0xab1c5ed5u,
    0xd807aa98u,0x12835b01u,0x243185beu,0x550c7dc3u,0x72be5d74u,0x80deb1feu,0x9bdc06a7u,0xc19bf174u,
    0xe49b69c1u,0xefbe4786u,0x0fc19dc6u,0x240ca1ccu,0x2de92c6fu,0x4a7484aau,0x5cb0a9dcu,0x76f988dau,
    0x983e5152u,0xa831c66du,0xb00327c8u,0xbf597fc7u,0xc6e00bf3u,0xd5a79147u,0x06ca6351u,0x14292967u,
    0x27b70a85u,0x2e1b2138u,0x4d2c6dfcu,0x53380d13u,0x650a7354u,0x766a0abbu,0x81c2c92eu,0x92722c85u,
    0xa2bfe8a1u,0xa81a664bu,0xc24b8b70u,0xc76c51a3u,0xd192e819u,0xd6990624u,0xf40e3585u,0x106aa070u,
    0x19a4c116u,0x1e376c08u,0x2748774cu,0x34b0bcb5u,0x391c0cb3u,0x4ed8aa4au,0x5b9cca4fu,0x682e6ff3u,
    0x748f82eeu,0x78a5636fu,0x84c87814u,0x8cc70208u,0x90befffau,0xa4506cebu,0xbef9a3f7u,0xc67178f2u };

  std::uint32_t w[64];
  for (std::size_t i = 0; i < 16; ++i) {
    w[i] = (static_cast<std::uint32_t>(p[i * 4]) << 24) |
           (static_cast<std::uint32_t>(p[i * 4 + 1]) << 16) |
           (static_cast<std::uint32_t>(p[i * 4 + 2]) << 8) |
           (static_cast<std::uint32_t>(p[i * 4 + 3]));
  }
  for (std::size_t i = 16; i < 64; ++i) {
    const std::uint32_t s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >> 3);
    const std::uint32_t s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }

  std::uint32_t a = c.h[0], b = c.h[1], cc = c.h[2], d = c.h[3];
  std::uint32_t e = c.h[4], f = c.h[5], g = c.h[6], hh = c.h[7];

  for (std::size_t i = 0; i < 64; ++i) {
    const std::uint32_t S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
    const std::uint32_t ch = (e & f) ^ (~e & g);
    const std::uint32_t t1 = hh + S1 + ch + K[i] + w[i];
    const std::uint32_t S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
    const std::uint32_t maj = (a & b) ^ (a & cc) ^ (b & cc);
    const std::uint32_t t2 = S0 + maj;
    hh = g; g = f; f = e; e = d + t1; d = cc; cc = b; b = a; a = t1 + t2;
  }

  c.h[0] += a; c.h[1] += b; c.h[2] += cc; c.h[3] += d;
  c.h[4] += e; c.h[5] += f; c.h[6] += g; c.h[7] += hh;
}

void sha256Update(Sha256Ctx& c, const std::uint8_t* data, std::size_t len) noexcept {
  c.total += len;
  std::size_t i = 0;
  if (c.blen != 0u) {
    while (i < len && c.blen < 64u) c.block[c.blen++] = data[i++];
    if (c.blen == 64u) { sha256Block(c, c.block); c.blen = 0u; }
  }
  while (len - i >= 64u) { sha256Block(c, data + i); i += 64u; }
  while (i < len) c.block[c.blen++] = data[i++];
}

void sha256Final(Sha256Ctx& c, std::uint8_t out[32]) noexcept {
  const std::uint64_t bits = c.total * 8u;
  std::uint8_t pad = 0x80u;
  sha256Update(c, &pad, 1u);
  pad = 0x00u;
  while (c.blen != 56u) sha256Update(c, &pad, 1u);
  std::uint8_t lenbytes[8];
  for (std::size_t k = 0; k < 8; ++k) {
    lenbytes[k] = static_cast<std::uint8_t>((bits >> (56u - 8u * k)) & 0xFFu);
  }
  sha256Update(c, lenbytes, 8u);
  for (std::size_t k = 0; k < 8; ++k) {
    out[k * 4]     = static_cast<std::uint8_t>((c.h[k] >> 24) & 0xFFu);
    out[k * 4 + 1] = static_cast<std::uint8_t>((c.h[k] >> 16) & 0xFFu);
    out[k * 4 + 2] = static_cast<std::uint8_t>((c.h[k] >> 8) & 0xFFu);
    out[k * 4 + 3] = static_cast<std::uint8_t>(c.h[k] & 0xFFu);
  }
}

// Longest codebook match at in[pos..inLen). Returns matched length (0 if none
// usable) and sets *idx to the 0-based entry index when length >= 2.
std::uint8_t longestMatch(const std::uint8_t* in, std::size_t pos, std::size_t inLen,
                          const Codebook& cb, std::uint16_t* idx) noexcept {
  std::uint8_t bestLen = 0u;
  std::uint16_t bestIdx = 0u;
  const std::size_t remaining = inLen - pos;
  for (std::uint16_t e = 0; e < cb.count; ++e) {
    const CodebookEntry& ce = cb.entries[e];
    if (ce.len < 2u) continue; // a 1-byte pattern never beats a literal
    if (ce.len > remaining) continue;
    if (ce.len <= bestLen) continue; // can't improve
    if (equalBytes(in + pos, ce.bytes, ce.len)) {
      bestLen = ce.len;
      bestIdx = e;
    }
  }
  if (bestLen >= 2u) { *idx = bestIdx; }
  return bestLen;
}

} // namespace

const char* statusName(Status s) noexcept {
  switch (s) {
    case Status::Ok: return "Ok";
    case Status::OutputTooSmall: return "OutputTooSmall";
    case Status::Truncated: return "Truncated";
    case Status::BadMagic: return "BadMagic";
    case Status::VersionMismatch: return "VersionMismatch";
    case Status::CrcMismatch: return "CrcMismatch";
    case Status::CrtaMismatch: return "CrtaMismatch";
    case Status::BadArgument: return "BadArgument";
    case Status::CodebookInvalid: return "CodebookInvalid";
    case Status::LengthMismatch: return "LengthMismatch";
  }
  return "Unknown";
}

bool codebookValid(const Codebook& cb, std::uint16_t* badIndex) noexcept {
  if (cb.count > kMaxCodebookEntries) {
    if (badIndex != nullptr) *badIndex = cb.count;
    return false;
  }
  if (cb.count != 0u && cb.entries == nullptr) {
    if (badIndex != nullptr) *badIndex = 0u;
    return false;
  }
  for (std::uint16_t e = 0; e < cb.count; ++e) {
    const CodebookEntry& ce = cb.entries[e];
    if (ce.bytes == nullptr || ce.len == 0u || ce.len > kMaxPatternLen) {
      if (badIndex != nullptr) *badIndex = e;
      return false;
    }
  }
  return true;
}

std::uint32_t crc32(const std::uint8_t* data, std::size_t len) noexcept {
  std::uint32_t crc = 0xFFFFFFFFu;
  for (std::size_t i = 0; i < len; ++i) {
    crc ^= data[i];
    for (int b = 0; b < 8; ++b) {
      const std::uint32_t mask = static_cast<std::uint32_t>(-(static_cast<std::int32_t>(crc & 1u)));
      crc = (crc >> 1) ^ (0xEDB88320u & mask);
    }
  }
  return ~crc;
}

void sha256(const std::uint8_t* data, std::size_t len, std::uint8_t out[32]) noexcept {
  Sha256Ctx c;
  sha256Init(c);
  sha256Update(c, data, len);
  sha256Final(c, out);
}

void hmacSha256(const std::uint8_t* key, std::size_t keyLen,
                const std::uint8_t* msg, std::size_t msgLen,
                std::uint8_t out[32]) noexcept {
  std::uint8_t k0[64];
  for (std::size_t i = 0; i < 64; ++i) k0[i] = 0x00u;
  if (keyLen > 64u) {
    sha256(key, keyLen, k0); // first 32 bytes hold the digest; rest stay zero
  } else {
    for (std::size_t i = 0; i < keyLen; ++i) k0[i] = key[i];
  }
  std::uint8_t ipad[64];
  std::uint8_t opad[64];
  for (std::size_t i = 0; i < 64; ++i) {
    ipad[i] = static_cast<std::uint8_t>(k0[i] ^ 0x36u);
    opad[i] = static_cast<std::uint8_t>(k0[i] ^ 0x5cu);
  }
  std::uint8_t inner[32];
  Sha256Ctx c;
  sha256Init(c);
  sha256Update(c, ipad, 64u);
  sha256Update(c, msg, msgLen);
  sha256Final(c, inner);

  sha256Init(c);
  sha256Update(c, opad, 64u);
  sha256Update(c, inner, 32u);
  sha256Final(c, out);
}

// Compute the CRTA tag over header[0..kHeaderLen) || orig.
static void crtaTag(const std::uint8_t* header, const std::uint8_t* orig,
                    std::size_t origLen, const std::uint8_t* key, std::size_t keyLen,
                    std::uint8_t out[32]) noexcept {
  // HMAC over two regions without concatenating into a heap buffer: feed the inner
  // hash incrementally. Re-derive ipad/opad here to keep this allocation-free.
  std::uint8_t k0[64];
  for (std::size_t i = 0; i < 64; ++i) k0[i] = 0x00u;
  if (keyLen > 64u) { sha256(key, keyLen, k0); }
  else { for (std::size_t i = 0; i < keyLen; ++i) k0[i] = key[i]; }
  std::uint8_t ipad[64];
  std::uint8_t opad[64];
  for (std::size_t i = 0; i < 64; ++i) {
    ipad[i] = static_cast<std::uint8_t>(k0[i] ^ 0x36u);
    opad[i] = static_cast<std::uint8_t>(k0[i] ^ 0x5cu);
  }
  Sha256Ctx c;
  std::uint8_t inner[32];
  sha256Init(c);
  sha256Update(c, ipad, 64u);
  sha256Update(c, header, kHeaderLen);
  sha256Update(c, orig, origLen);
  sha256Final(c, inner);

  sha256Init(c);
  sha256Update(c, opad, 64u);
  sha256Update(c, inner, 32u);
  sha256Final(c, out);
}

Status encodeFrame(const std::uint8_t* in, std::size_t inLen,
                   std::uint8_t* out, std::size_t outCap, std::size_t* outLen,
                   const Codebook& cb,
                   const std::uint8_t* crtaKey, std::size_t crtaKeyLen) noexcept {
  if (outLen == nullptr) return Status::BadArgument;
  *outLen = 0u;
  if ((in == nullptr && inLen != 0u) || out == nullptr) return Status::BadArgument;
  if (inLen > 0xFFFFFFFFu) return Status::BadArgument;
  if (!codebookValid(cb, nullptr) || cb.version != kCodebookVersion) {
    return Status::CodebookInvalid;
  }
  if (crtaKey == nullptr && crtaKeyLen != 0u) return Status::BadArgument;

  // Encode the codeword stream into the payload region first.
  std::size_t o = kHeaderLen;
  std::size_t pos = 0u;
  while (pos < inLen) {
    std::uint16_t idx = 0u;
    const std::uint8_t m = longestMatch(in, pos, inLen, cb, &idx);
    if (m >= 2u) {
      if (o + 2u > outCap) return Status::OutputTooSmall;
      out[o++] = kEsc;
      out[o++] = static_cast<std::uint8_t>(idx + 1u); // 1..count
      pos += m;
    } else {
      const std::uint8_t bch = in[pos];
      if (bch == kEsc) {
        if (o + 2u > outCap) return Status::OutputTooSmall;
        out[o++] = kEsc;
        out[o++] = 0x00u; // literal ESC marker
      } else {
        if (o + 1u > outCap) return Status::OutputTooSmall;
        out[o++] = bch;
      }
      pos += 1u;
    }
  }
  const std::size_t payloadLen = o - kHeaderLen;
  if (o + kTagLen > outCap) return Status::OutputTooSmall;

  // Header.
  putU32(out + 0, kMagic);
  putU16(out + 4, kCodebookVersion);
  putU16(out + 6, 0u);
  putU32(out + 8, static_cast<std::uint32_t>(inLen));
  putU32(out + 12, static_cast<std::uint32_t>(payloadLen));
  putU32(out + 16, crc32(in, inLen));

  // CRTA tag over header || orig.
  crtaTag(out, in, inLen, crtaKey, crtaKeyLen, out + o);
  o += kTagLen;

  *outLen = o;
  return Status::Ok;
}

Status decodeFrame(const std::uint8_t* in, std::size_t inLen,
                   std::uint8_t* out, std::size_t outCap, std::size_t* outLen,
                   const Codebook& cb,
                   const std::uint8_t* crtaKey, std::size_t crtaKeyLen) noexcept {
  if (outLen == nullptr) return Status::BadArgument;
  *outLen = 0u;
  if (in == nullptr || (out == nullptr && outCap != 0u)) return Status::BadArgument;
  if (!codebookValid(cb, nullptr)) return Status::CodebookInvalid;
  if (crtaKey == nullptr && crtaKeyLen != 0u) return Status::BadArgument;
  if (inLen < kFrameOverhead) return Status::Truncated;

  if (getU32(in + 0) != kMagic) return Status::BadMagic;
  const std::uint16_t ver = getU16(in + 4);
  if (ver != cb.version || ver != kCodebookVersion) return Status::VersionMismatch;
  const std::uint32_t origLen = getU32(in + 8);
  const std::uint32_t payloadLen = getU32(in + 12);
  const std::uint32_t wantCrc = getU32(in + 16);

  if (static_cast<std::size_t>(payloadLen) + kFrameOverhead != inLen) {
    return Status::Truncated;
  }
  if (origLen > outCap) return Status::OutputTooSmall;

  const std::uint8_t* payload = in + kHeaderLen;
  std::size_t o = 0u;
  std::size_t i = 0u;
  while (i < payloadLen) {
    const std::uint8_t c0 = payload[i++];
    if (c0 != kEsc) {
      if (o + 1u > outCap) return Status::OutputTooSmall;
      out[o++] = c0;
      continue;
    }
    if (i >= payloadLen) return Status::Truncated;
    const std::uint8_t t = payload[i++];
    if (t == 0x00u) {
      if (o + 1u > outCap) return Status::OutputTooSmall;
      out[o++] = kEsc;
    } else {
      const std::uint16_t entry = static_cast<std::uint16_t>(t - 1u);
      if (entry >= cb.count) return Status::CodebookInvalid;
      const CodebookEntry& ce = cb.entries[entry];
      if (o + ce.len > outCap) return Status::OutputTooSmall;
      copyBytes(out + o, ce.bytes, ce.len);
      o += ce.len;
    }
  }

  if (o != static_cast<std::size_t>(origLen)) return Status::LengthMismatch;
  if (crc32(out, o) != wantCrc) return Status::CrcMismatch;

  std::uint8_t want[32];
  crtaTag(in, out, o, crtaKey, crtaKeyLen, want);
  if (!tagEqual(want, payload + payloadLen)) return Status::CrtaMismatch;

  *outLen = o;
  return Status::Ok;
}

} // namespace abcodec
