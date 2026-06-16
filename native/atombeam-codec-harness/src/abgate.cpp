// abgate.cpp — implementation of the freestanding VeriGate edge gate.
//
// Depends only on <cstdint>/<cstddef> (via abgate.hpp). No heap, no OS, no libc
// string/math: byte and string helpers are hand-rolled (mirroring abcodec.cpp),
// crypto (SHA-256/HMAC) is injected via CryptoVtbl, and the two transcendentals the
// VTS combiner needs (ln/exp) are injected via MathVtbl. The freestanding gate in
// tools/run_gate.sh enforces this boundary; see abgate.hpp for the honesty scope.
//
// The check FAMILIES, the verdict rule, and the VTS math mirror the TypeScript edge
// verifier (lib/verigate-edge). The bundled checks are a REFERENCE battery, not
// AtomBeam's proprietary production checks.

#include "abgate/abgate.hpp"

namespace abgate {

namespace {

// ---- Byte / string helpers (no libc) ---------------------------------------

std::size_t strLen(const char* s) noexcept {
  std::size_t n = 0;
  if (s) {
    while (s[n] != '\0') ++n;
  }
  return n;
}

bool strEq(const char* a, const char* b) noexcept {
  if (a == b) return true;
  if (!a || !b) return false;
  std::size_t i = 0;
  while (a[i] != '\0' && b[i] != '\0') {
    if (a[i] != b[i]) return false;
    ++i;
  }
  return a[i] == b[i];
}

// Lexicographic compare of two NUL-terminated keys: <0, 0, >0.
int strCmp(const char* a, const char* b) noexcept {
  std::size_t i = 0;
  for (;; ++i) {
    const unsigned char ca = static_cast<unsigned char>(a[i]);
    const unsigned char cb = static_cast<unsigned char>(b[i]);
    if (ca != cb) return ca < cb ? -1 : 1;
    if (ca == 0u) return 0;
  }
}

void copyBytes(std::uint8_t* dst, const std::uint8_t* src, std::size_t n) noexcept {
  for (std::size_t i = 0; i < n; ++i) dst[i] = src[i];
}

// Copy a NUL-terminated string into a fixed buffer, always NUL-terminating and
// truncating if the source is longer than the buffer.
void copyStr(char* dst, std::size_t cap, const char* src) noexcept {
  if (cap == 0u) return;
  std::size_t i = 0;
  if (src) {
    for (; src[i] != '\0' && i + 1u < cap; ++i) dst[i] = src[i];
  }
  dst[i] = '\0';
}

// Constant-time-ish 32-byte tag compare (no early exit).
bool tagEqual(const std::uint8_t* a, const std::uint8_t* b) noexcept {
  std::uint8_t diff = 0u;
  for (std::size_t i = 0; i < kTagLen; ++i) {
    diff = static_cast<std::uint8_t>(diff | (a[i] ^ b[i]));
  }
  return diff == 0u;
}

void hexEncode(const std::uint8_t* in, std::size_t n, char* out) noexcept {
  static const char* h = "0123456789abcdef";
  for (std::size_t i = 0; i < n; ++i) {
    out[i * 2u] = h[(in[i] >> 4) & 0xFu];
    out[i * 2u + 1u] = h[in[i] & 0xFu];
  }
}

// ---- Bounded append-only byte buffer (canonical preimages) -----------------

struct Buf {
  std::uint8_t* p;
  std::size_t   cap;
  std::size_t   len;
  bool          ok;  // false once an append would have overflowed
};

void bAppend(Buf& b, const std::uint8_t* src, std::size_t n) noexcept {
  if (!b.ok) return;
  if (b.len + n > b.cap) { b.ok = false; return; }
  for (std::size_t i = 0; i < n; ++i) b.p[b.len + i] = src[i];
  b.len += n;
}

void bByte(Buf& b, std::uint8_t v) noexcept { bAppend(b, &v, 1u); }

void bStr(Buf& b, const char* s) noexcept {
  bAppend(b, reinterpret_cast<const std::uint8_t*>(s), strLen(s));
}

void bU64(Buf& b, std::uint64_t v) noexcept {
  std::uint8_t t[8];
  for (std::size_t i = 0; i < 8; ++i) t[i] = static_cast<std::uint8_t>((v >> (i * 8u)) & 0xFFu);
  bAppend(b, t, 8u);
}

void bF64(Buf& b, double v) noexcept {
  // Byte view of the IEEE-754 value (reading an object as bytes is well-defined).
  const std::uint8_t* t = reinterpret_cast<const std::uint8_t*>(&v);
  bAppend(b, t, sizeof v);
}

constexpr std::uint8_t kFS = 0x1Fu;  // field separator within a record
constexpr std::uint8_t kRS = 0x1Eu;  // record separator between fields

// Append one typed field value to a canonical buffer.
void bFieldValue(Buf& b, const FieldView& f) noexcept {
  bByte(b, static_cast<std::uint8_t>(f.type));
  switch (f.type) {
    case FieldType::I64: bU64(b, static_cast<std::uint64_t>(f.i64)); break;
    case FieldType::F64: bF64(b, f.f64); break;
    case FieldType::Bytes: bAppend(b, f.data, f.len); break;
  }
}

// ---- Field lookup + numeric coercion ---------------------------------------

const FieldView* findField(const PayloadView& in, const char* name) noexcept {
  for (std::size_t i = 0; i < in.fieldCount; ++i) {
    if (strEq(in.fields[i].key, name)) return &in.fields[i];
  }
  return nullptr;
}

// Numeric value of a field, if it is numeric. Returns false for Bytes / missing.
bool numericOf(const FieldView* f, double& out) noexcept {
  if (!f) return false;
  if (f->type == FieldType::I64) { out = static_cast<double>(f->i64); return true; }
  if (f->type == FieldType::F64) { out = f->f64; return true; }
  return false;
}

bool typeMatches(FieldType spec, FieldType actual) noexcept {
  if (spec == FieldType::Bytes) return actual == FieldType::Bytes;
  // Numeric spec (I64/F64) accepts either integer or float decoded value.
  return actual == FieldType::I64 || actual == FieldType::F64;
}

// Continuous comfort margin for a value inside [min,max]: 1 at center, 0 at a bound.
// Returns false when the window is not two-sided (no gradient to measure).
bool insideMargin(double value, bool hasMin, double mn, bool hasMax, double mx,
                  float& out) noexcept {
  if (!hasMin || !hasMax || mx <= mn) return false;
  const double half = (mx - mn) / 2.0;
  double m = 1.0 - (value - (mn + mx) / 2.0 < 0.0
                        ? -(value - (mn + mx) / 2.0)
                        : (value - (mn + mx) / 2.0)) /
                       half;
  if (m < 0.0) m = 0.0;
  if (m > 1.0) m = 1.0;
  out = static_cast<float>(m);
  return true;
}

// ---- Schema / codebook lookup ----------------------------------------------

const SchemaSpec* findSchema(const Config& cfg, const char* schemaId) noexcept {
  for (std::size_t i = 0; i < cfg.schemaCount; ++i) {
    if (strEq(cfg.schemas[i].schemaId, schemaId)) return &cfg.schemas[i];
  }
  return nullptr;
}

const FieldSpec* findFieldSpec(const SchemaSpec* s, const char* name) noexcept {
  if (!s) return nullptr;
  for (std::size_t i = 0; i < s->fieldCount; ++i) {
    if (strEq(s->fields[i].name, name)) return &s->fields[i];
  }
  return nullptr;
}

const CodebookSpec* findCodebook(const Config& cfg, const char* id) noexcept {
  for (std::size_t i = 0; i < cfg.codebookCount; ++i) {
    if (strEq(cfg.codebooks[i].codebookId, id)) return &cfg.codebooks[i];
  }
  return nullptr;
}

// ---- CheckResult emission ---------------------------------------------------

CheckResult makeCheck(const char* id, bool passed, Severity sev) noexcept {
  CheckResult c{};
  copyStr(c.checkId, kMaxCheckIdLen, id);
  c.passed = passed;
  c.severity = sev;
  c.hasMargin = false;
  c.margin = 0.0f;
  return c;
}

CheckResult makeCheckM(const char* id, bool passed, Severity sev, float margin) noexcept {
  CheckResult c = makeCheck(id, passed, sev);
  c.hasMargin = true;
  c.margin = margin;
  return c;
}

// ---- The reference check battery (mirrors checks.ts families) ---------------

CheckResult checkCodebook(const PayloadView& in, const Config& cfg) noexcept {
  const CodebookSpec* cb = findCodebook(cfg, in.codebookId);
  if (!cb) return makeCheck("codebook.id", false, Severity::Hard);
  for (std::size_t i = 0; i < cb->versionCount; ++i) {
    if (strEq(cb->versions[i], in.codebookVersion)) {
      return makeCheck("codebook.match", true, Severity::Info);
    }
  }
  return makeCheck("codebook.version", false, Severity::Soft);
}

CheckResult checkSchema(const PayloadView& in, const Config& cfg) noexcept {
  const SchemaSpec* s = findSchema(cfg, in.schemaId);
  if (!s) return makeCheck("schema.id", false, Severity::Hard);
  for (std::size_t i = 0; i < s->requiredCount; ++i) {
    if (!findField(in, s->required[i])) {
      return makeCheck("schema.required", false, Severity::Hard);
    }
  }
  for (std::size_t i = 0; i < in.fieldCount; ++i) {
    const FieldSpec* fs = findFieldSpec(s, in.fields[i].key);
    if (!fs) continue;  // unknown extra fields tolerated
    if (!typeMatches(fs->type, in.fields[i].type)) {
      return makeCheck("schema.type", false, Severity::Hard);
    }
  }
  return makeCheck("schema.valid", true, Severity::Info);
}

CheckResult checkRanges(const PayloadView& in, const Config& cfg) noexcept {
  const SchemaSpec* s = findSchema(cfg, in.schemaId);
  if (!s) return makeCheck("range.skip", true, Severity::Info);
  bool haveWorst = false;
  float worst = 1.0f;
  for (std::size_t i = 0; i < in.fieldCount; ++i) {
    const FieldSpec* fs = findFieldSpec(s, in.fields[i].key);
    if (!fs || fs->type == FieldType::Bytes) continue;
    double v;
    if (!numericOf(&in.fields[i], v)) continue;
    const bool belowMin = fs->hasMin && v < fs->min;
    const bool aboveMax = fs->hasMax && v > fs->max;
    const bool nan = !(v == v);
    if (belowMin || aboveMax || nan) {
      return makeCheck("range.bounds", false, fs->rangeSeverity);
    }
    float fm;
    if (insideMargin(v, fs->hasMin, fs->min, fs->hasMax, fs->max, fm)) {
      if (!haveWorst || fm < worst) { worst = fm; haveWorst = true; }
    }
  }
  return haveWorst ? makeCheckM("range.ok", true, Severity::Info, worst)
                   : makeCheck("range.ok", true, Severity::Info);
}

CheckResult checkDrift(const PayloadView& in, const Config& cfg) noexcept {
  const SchemaSpec* s = findSchema(cfg, in.schemaId);
  if (!s || !s->hasExpectedBytes) return makeCheck("drift.skip", true, Severity::Info);
  const std::size_t d = in.decodedBytes;
  if (d < s->expBytesMin || d > s->expBytesMax) {
    return makeCheck("drift.size", false, Severity::Soft);
  }
  float fm;
  if (insideMargin(static_cast<double>(d), true, static_cast<double>(s->expBytesMin),
                   true, static_cast<double>(s->expBytesMax), fm)) {
    return makeCheckM("drift.ok", true, Severity::Info, fm);
  }
  return makeCheck("drift.ok", true, Severity::Info);
}

// Self-checksum integrity. If a "checksum" field (hex bytes) is present, recompute
// SHA-256 over a NATIVE canonical serialization of the other fields (sorted by key)
// and compare. The canonical form is self-consistent on target; it is NOT required
// to byte-match the host JSON canonicalizer. Absent checksum ⇒ informational.
CheckResult checkCorruption(const PayloadView& in, const Config& cfg) noexcept {
  const FieldView* sum = findField(in, "checksum");
  if (!sum) return makeCheck("corruption.nochecksum", true, Severity::Info);
  if (sum->type != FieldType::Bytes || sum->len != kDigestLen * 2u) {
    return makeCheck("corruption.checksum", false, Severity::Hard);
  }
  // Sort field indices (excluding the checksum field) by key, ascending.
  std::size_t idx[kMaxFields];
  std::size_t n = 0;
  for (std::size_t i = 0; i < in.fieldCount && n < kMaxFields; ++i) {
    if (strEq(in.fields[i].key, "checksum")) continue;
    idx[n++] = i;
  }
  for (std::size_t i = 1; i < n; ++i) {  // insertion sort (small n, no heap)
    const std::size_t key = idx[i];
    std::size_t j = i;
    while (j > 0 && strCmp(in.fields[idx[j - 1]].key, in.fields[key].key) > 0) {
      idx[j] = idx[j - 1];
      --j;
    }
    idx[j] = key;
  }
  std::uint8_t scratch[kCanonCap];
  Buf b{scratch, kCanonCap, 0u, true};
  for (std::size_t i = 0; i < n; ++i) {
    const FieldView& f = in.fields[idx[i]];
    bStr(b, f.key);
    bByte(b, kFS);
    bFieldValue(b, f);
    bByte(b, kRS);
  }
  if (!b.ok) return makeCheck("corruption.checksum", false, Severity::Hard);  // fail closed
  std::uint8_t got[kDigestLen];
  cfg.crypto.sha256(b.p, b.len, got);
  char hex[kDigestLen * 2u];
  hexEncode(got, kDigestLen, hex);
  bool same = true;  // compare against the claimed hex (constant-time-ish)
  for (std::size_t i = 0; i < kDigestLen * 2u; ++i) {
    if (hex[i] != static_cast<char>(sum->data[i])) same = false;
  }
  return same ? makeCheck("corruption.ok", true, Severity::Info)
              : makeCheck("corruption.checksum", false, Severity::Hard);
}

bool evalPredicate(const PayloadView& in, const FieldPredicate& p) noexcept {
  double v;
  const bool num = numericOf(findField(in, p.field), v);
  switch (p.op) {
    case PredOp::Eq: return num && v == p.value;
    case PredOp::Ne: return !(num && v == p.value);
    case PredOp::Lt: return num && v < p.value;
    case PredOp::Lte: return num && v <= p.value;
    case PredOp::Gt: return num && v > p.value;
    case PredOp::Gte: return num && v >= p.value;
  }
  return false;
}

CheckResult checkConsistency(const PayloadView& in, const Config& cfg) noexcept {
  const SchemaSpec* s = findSchema(cfg, in.schemaId);
  if (!s || s->ruleCount == 0u) return makeCheck("consistency.skip", true, Severity::Info);
  for (std::size_t i = 0; i < s->ruleCount; ++i) {
    const ConsistencyRule& r = s->rules[i];
    if (!evalPredicate(in, r.ifP)) continue;
    if (!evalPredicate(in, r.thenP)) {
      return makeCheck(r.checkId, false, r.severity);
    }
  }
  return makeCheck("consistency.ok", true, Severity::Info);
}

// CRTA: recompute HMAC over a native preimage of {codebookId, codebookVersion,
// bits, sequence} and compare to the encoder's tag. Keyed authentication of the
// codeword<->codebook binding (not mere corruption-evidence).
CheckResult checkCodewordRoundtrip(const PayloadView& in, const Config& cfg) noexcept {
  const CodewordView* a = in.codeword;
  if (!a) return makeCheck("codeword.noattestation", true, Severity::Info);
  const std::uint8_t* key = nullptr;
  std::size_t keyLen = 0;
  if (!cfg.keys.resolve || !cfg.keys.resolve(cfg.keys.ctx, a->keyId, &key, &keyLen) ||
      !key || keyLen == 0u) {
    return makeCheck("codeword.nokey", false, Severity::Soft);
  }
  std::uint8_t scratch[kCanonCap];
  Buf b{scratch, kCanonCap, 0u, true};
  bStr(b, in.codebookId);
  bByte(b, kFS);
  bStr(b, in.codebookVersion);
  bByte(b, kFS);
  bAppend(b, a->bits, a->bitsLen);
  bByte(b, kFS);
  bU64(b, a->sequence);
  if (!b.ok) return makeCheck("codeword.roundtrip", false, Severity::Hard);  // fail closed
  std::uint8_t tag[kTagLen];
  if (!cfg.crypto.hmacSha256(key, keyLen, b.p, b.len, tag)) {
    return makeCheck("codeword.roundtrip", false, Severity::Hard);  // crypto failed ⇒ closed
  }
  return tagEqual(tag, a->tag) ? makeCheck("codeword.roundtrip", true, Severity::Info)
                               : makeCheck("codeword.roundtrip", false, Severity::Hard);
}

// ---- Verdict + VTS ----------------------------------------------------------

Verdict deriveVerdict(const CheckResult* c, std::size_t n) noexcept {
  bool soft = false;
  for (std::size_t i = 0; i < n; ++i) {
    if (c[i].passed) continue;
    if (c[i].severity == Severity::Hard) return Verdict::Rejected;
    if (c[i].severity == Severity::Soft) soft = true;
  }
  return soft ? Verdict::Caveated : Verdict::Verified;
}

double reliabilityOf(const CheckResult& c, const VtsPolicy& p) noexcept {
  if (!c.passed) {
    return c.severity == Severity::Soft ? static_cast<double>(p.epsSoft)
                                        : static_cast<double>(p.epsHard);
  }
  if (!c.hasMargin) return 1.0;
  return static_cast<double>(p.rhoFloor) +
         (1.0 - static_cast<double>(p.rhoFloor)) * static_cast<double>(c.margin);
}

// Weight for a check family (the checkId prefix before the first '.').
double weightOf(const char* checkId, const VtsPolicy& p) noexcept {
  for (std::size_t i = 0; i < p.weightCount; ++i) {
    const char* fam = p.weights[i].family;
    std::size_t k = 0;
    bool match = true;
    for (; fam[k] != '\0'; ++k) {
      if (checkId[k] != fam[k]) { match = false; break; }
    }
    // family must be exactly the prefix up to '.' or end of checkId.
    if (match && (checkId[k] == '.' || checkId[k] == '\0')) {
      return static_cast<double>(p.weights[i].weight);
    }
  }
  return static_cast<double>(p.defaultWeight);
}

std::uint8_t computeVts(const CheckResult* c, std::size_t n, const Config& cfg) noexcept {
  const VtsPolicy& p = cfg.vts;
  const double epsHard = static_cast<double>(p.epsHard);
  double wSum = 0.0;
  double wLnSum = 0.0;
  for (std::size_t i = 0; i < n; ++i) {
    double w = weightOf(c[i].checkId, p);
    if (!(w == w) || w <= 0.0) w = 1.0;  // non-finite / non-positive ⇒ unit weight
    double r = reliabilityOf(c[i], p);
    if (!(r == r)) r = epsHard;           // NaN ⇒ fail closed
    if (r < epsHard) r = epsHard;         // clamp to [epsHard, 1]
    if (r > 1.0) r = 1.0;
    wSum += w;
    wLnSum += w * cfg.math.ln(r);
  }
  double T = wSum > 0.0 ? cfg.math.exp(wLnSum / wSum) : 1.0;
  if (!(T == T)) T = epsHard;
  if (T < epsHard) T = epsHard;
  if (T > 1.0) T = 1.0;
  double scaled = 100.0 * T;
  // round half up; scaled ∈ [0,100].
  std::uint32_t r = static_cast<std::uint32_t>(scaled + 0.5);
  if (r > 100u) r = 100u;
  return static_cast<std::uint8_t>(r);
}

// ---- Canonical preimages for inputHash + receipt digest --------------------

bool canonInput(const PayloadView& in, std::uint8_t* out, std::size_t outCap,
                std::size_t& outLen) noexcept {
  Buf b{out, outCap, 0u, true};
  bStr(b, in.payloadId);     bByte(b, kRS);
  bStr(b, in.codebookId);    bByte(b, kFS);
  bStr(b, in.codebookVersion); bByte(b, kRS);
  bStr(b, in.sourceNode);    bByte(b, kRS);
  bStr(b, in.schemaId);      bByte(b, kRS);
  bU64(b, in.decodedAtUnixMicros); bByte(b, kRS);
  bU64(b, static_cast<std::uint64_t>(in.decodedBytes)); bByte(b, kRS);
  for (std::size_t i = 0; i < in.fieldCount; ++i) {  // input order (deterministic)
    bStr(b, in.fields[i].key);
    bByte(b, kFS);
    bFieldValue(b, in.fields[i]);
    bByte(b, kRS);
  }
  if (in.codeword) {
    bStr(b, in.codeword->keyId); bByte(b, kFS);
    bAppend(b, in.codeword->bits, in.codeword->bitsLen); bByte(b, kFS);
    bU64(b, in.codeword->sequence); bByte(b, kFS);
    bAppend(b, in.codeword->tag, kTagLen);
  }
  outLen = b.len;
  return b.ok;
}

bool canonReceiptBody(const Receipt& r, std::uint8_t* out, std::size_t outCap,
                      std::size_t& outLen) noexcept {
  Buf b{out, outCap, 0u, true};
  bStr(b, r.receiptId);       bByte(b, kRS);
  bStr(b, r.contractVersion); bByte(b, kRS);
  bAppend(b, r.inputHash, kDigestLen); bByte(b, kRS);
  bStr(b, r.codebookVersion); bByte(b, kRS);
  for (std::size_t i = 0; i < r.checkCount; ++i) {
    const CheckResult& c = r.checksRun[i];
    bStr(b, c.checkId);
    bByte(b, kFS);
    bByte(b, c.passed ? 1u : 0u);
    bByte(b, static_cast<std::uint8_t>(c.severity));
    bByte(b, c.hasMargin ? 1u : 0u);
    bF64(b, static_cast<double>(c.margin));
    bByte(b, kRS);
  }
  bByte(b, static_cast<std::uint8_t>(r.verdict)); bByte(b, kRS);
  bByte(b, r.confidence); bByte(b, kRS);
  bU64(b, static_cast<std::uint64_t>(r.latencyMicros)); bByte(b, kRS);
  bU64(b, r.issuedAtUnixMicros);
  outLen = b.len;
  return b.ok;
}

}  // namespace

// ---- Public surface ---------------------------------------------------------

const char* statusName(Status s) noexcept {
  switch (s) {
    case Status::Ok: return "Ok";
    case Status::BadArgument: return "BadArgument";
    case Status::TooManyChecks: return "TooManyChecks";
    case Status::TooManyFields: return "TooManyFields";
    case Status::NoCrypto: return "NoCrypto";
    case Status::BudgetExceeded: return "BudgetExceeded";
  }
  return "Unknown";
}

Status verify(const PayloadView& in, const Config& cfg, Receipt& outReceipt,
              Timing& outTiming) noexcept {
  // Caller-contract validation (fail closed; outReceipt untouched on non-Ok).
  if (!in.payloadId || !in.codebookId || !in.codebookVersion || !in.schemaId ||
      !in.sourceNode) {
    return Status::BadArgument;
  }
  if (in.fieldCount > kMaxFields || (in.fieldCount > 0u && !in.fields)) {
    return Status::TooManyFields;
  }
  if (!cfg.crypto.sha256 || !cfg.crypto.hmacSha256) return Status::NoCrypto;
  if (!cfg.math.ln || !cfg.math.exp) return Status::BadArgument;

  // Run the fixed reference battery in canonical order.
  CheckResult checks[kMaxChecks];
  std::size_t n = 0;
  checks[n++] = checkCodebook(in, cfg);
  checks[n++] = checkSchema(in, cfg);
  checks[n++] = checkRanges(in, cfg);
  checks[n++] = checkDrift(in, cfg);
  checks[n++] = checkCorruption(in, cfg);
  checks[n++] = checkConsistency(in, cfg);
  checks[n++] = checkCodewordRoundtrip(in, cfg);
  if (n > kMaxChecks) return Status::TooManyChecks;  // (static: 7 <= kMaxChecks)

  const Verdict verdict = deriveVerdict(checks, n);
  const std::uint8_t confidence = computeVts(checks, n, cfg);

  // inputHash over the canonical payload preimage.
  std::uint8_t canon[kCanonCap];
  std::size_t clen = 0;
  if (!canonInput(in, canon, kCanonCap, clen)) return Status::BadArgument;  // overflow
  std::uint8_t inputHash[kDigestLen];
  cfg.crypto.sha256(canon, clen, inputHash);

  // Assemble the receipt body (everything but the digest).
  Receipt r{};
  // Deterministic receiptId: "rcpt-" + 12 hex of inputHash (no clock/counter).
  copyStr(r.receiptId, kMaxIdLen, "rcpt-");
  hexEncode(inputHash, 6u, r.receiptId + 5);
  r.receiptId[5 + 12] = '\0';
  copyStr(r.contractVersion, kMaxIdLen, kContractVersion);
  copyBytes(r.inputHash, inputHash, kDigestLen);
  copyStr(r.codebookVersion, kMaxIdLen, in.codebookVersion);
  for (std::size_t i = 0; i < n; ++i) r.checksRun[i] = checks[i];
  r.checkCount = n;
  r.verdict = verdict;
  r.confidence = confidence;
  r.latencyMicros = 0u;  // freestanding core reads no clock; integrator measures WCET
  r.issuedAtUnixMicros = in.decodedAtUnixMicros;  // deterministic (caller-supplied)

  // digest = SHA-256 over the canonical receipt body (corruption-evidence).
  std::size_t blen = 0;
  if (!canonReceiptBody(r, canon, kCanonCap, blen)) return Status::BadArgument;
  cfg.crypto.sha256(canon, blen, r.digest);

  outReceipt = r;
  outTiming.totalMicros = 0u;  // no on-core clock
  outTiming.budgetMicros = cfg.fastPathBudgetMicros;
  outTiming.withinBudget = true;  // 0 <= budget; real timing is the integrator's
  return Status::Ok;
}

}  // namespace abgate
