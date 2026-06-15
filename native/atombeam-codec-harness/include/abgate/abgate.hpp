// abgate.hpp — Freestanding VeriGate edge-gate interface SKETCH (RTOS side).
//
// SCOPE / HONESTY (read this first):
//   * This is an INTERFACE SKETCH, not an implementation. There are NO definitions
//     here and nothing is wired into the build or the portability gate report. It
//     exists to pin down the on-target API surface so the encoder/decoder, SDK, and
//     embedded teams can agree on shapes before any RTOS port is attempted.
//   * It claims NOTHING about running on, or being certified for, any RTOS. The
//     repo's harness proves a portability BOUNDARY + codec correctness on the BUILD
//     HOST only; this header inherits that boundary and nothing more.
//   * The design mirrors abcodec.hpp's freestanding discipline: depends only on the
//     freestanding headers <cstdint>/<cstddef>, declares no dynamic allocation, no
//     locks, no files, no OS service, and no hidden statics on the hot path.
//   * Crypto is INJECTED by the caller (see CryptoVtbl) so the gate core stays
//     freestanding and the target supplies its own (FIPS / hardware / secure
//     element) implementation. The HMAC here is conceptually the same non-FIPS
//     software primitive used by the reference codec unless the target replaces it.
//
// This header is the C++ analogue of the TypeScript edge verifier
// (lib/verigate-edge): runChecks -> deriveVerdict -> computeVts -> stamped receipt.
// Field names intentionally track @workspace/verigate-contract so the wire contract
// stays the single source of truth across host and target.

#ifndef ABGATE_ABGATE_HPP
#define ABGATE_ABGATE_HPP

#include <cstddef>
#include <cstdint>

namespace abgate {

// ---- Compile-time bounds (no heap: everything is fixed-capacity) -------------
//
// These caps make every buffer stack/struct-resident and give the gate a provable
// upper bound on work per call (a precondition for WCET analysis on target). Tune
// per deployment; they are deliberately conservative placeholders.
inline constexpr std::size_t kMaxChecks      = 32u;  // checks evaluated per payload
inline constexpr std::size_t kMaxFields      = 64u;  // decoded fields in a payload
inline constexpr std::size_t kMaxIdLen       = 48u;  // payloadId / schemaId / keyId
inline constexpr std::size_t kMaxCheckIdLen  = 32u;  // e.g. "drift.codebookVersion"
inline constexpr std::size_t kMaxFamilies    = 16u;  // VTS check-family weight slots
inline constexpr std::size_t kMaxFamilyLen   = 24u;  // checkId prefix (the "family")
inline constexpr std::size_t kDigestLen      = 32u;  // SHA-256
inline constexpr std::size_t kTagLen         = 32u;  // HMAC-SHA256 / CRTA tag
inline constexpr std::size_t kMaxCodewordLen = 64u;  // CRTA codeword block bytes

// ---- Enums (mirror the wire contract) ---------------------------------------

enum class Verdict : std::uint8_t {
  Verified = 0,
  Caveated = 1,
  Rejected = 2,
};

// info: observational; soft: >=1 soft fail => caveated; hard: any hard fail => rejected.
enum class Severity : std::uint8_t {
  Info = 0,
  Soft = 1,
  Hard = 2,
};

enum class Status : int {
  Ok = 0,
  BadArgument = 1,    // null pointer / out-of-range length supplied by caller
  TooManyChecks = 2,  // check count would exceed kMaxChecks
  TooManyFields = 3,  // field count would exceed kMaxFields
  NoCrypto = 4,       // a check needed crypto but no CryptoVtbl was provided
  BudgetExceeded = 5, // hot path exceeded the configured WCET budget (advisory)
};

const char* statusName(Status s) noexcept;  // (defined by a future .cpp)

// ---- Decoded-field view (no ownership; the decoder owns the bytes) -----------
//
// A typed, fixed-shape replacement for the host's dynamic `data` record. The gate
// reads through these views; it never copies or allocates.
enum class FieldType : std::uint8_t { I64 = 0, F64 = 1, Bytes = 2 };

struct FieldView {
  const char* key;          // not owned; NUL-terminated, <= kMaxIdLen
  FieldType   type;
  std::int64_t i64;         // valid when type == I64
  double       f64;         // valid when type == F64
  const std::uint8_t* data; // valid when type == Bytes (not owned)
  std::size_t  len;         // byte length when type == Bytes
};

// ---- Codeword Round-Trip Attestation (CRTA) view ----------------------------
//
// The keyed codeword<->codebook binding. `tag` is what the encoder stamped; the
// gate recomputes HMAC(key, {codebookId, codebookVersion, bits, sequence}) via the
// injected crypto and accepts only on agreement. Unlike the receipt digest this is
// authentication, not mere corruption-evidence. The key is resolved out-of-band by
// `keyId`; it is never embedded in this struct.
struct CodewordView {
  const char*   keyId;                 // not owned; selects the per-link key
  const std::uint8_t* bits;            // codeword block the decoder consumed
  std::size_t   bitsLen;               // <= kMaxCodewordLen
  std::uint64_t sequence;              // monotonic; binds ordering / resists replay
  std::uint8_t  tag[kTagLen];          // encoder's HMAC-SHA256 tag
};

// ---- Payload presented to the gate (mirrors PayloadEnvelope) -----------------
struct PayloadView {
  const char* payloadId;               // not owned
  const char* codebookId;              // not owned
  const char* codebookVersion;         // not owned
  const char* sourceNode;              // not owned
  const char* schemaId;                // not owned
  std::uint64_t decodedAtUnixMicros;   // monotonic/wall clock supplied by caller
  const FieldView* fields;             // not owned; `fieldCount` entries
  std::size_t fieldCount;              // <= kMaxFields
  std::size_t decodedBytes;            // real decoded size (drift heuristic)
  const CodewordView* codeword;        // optional CRTA; null if absent
};

// ---- Single check result (mirrors CheckResult) ------------------------------
struct CheckResult {
  char     checkId[kMaxCheckIdLen];    // copied in (fixed buffer, no heap)
  bool     passed;
  Severity severity;
  bool     hasMargin;                  // structural-binary checks have no margin
  float    margin;                     // [0,1] pass-comfort when hasMargin
};

// ---- Crypto injection (keeps the gate core freestanding & portable) ----------
//
// The target supplies these. Returning false signals an internal crypto failure;
// the gate fails closed (treats the dependent check as a hard failure). Providing
// `ed25519Sign` is optional and reserved for future receipt authorship.
struct CryptoVtbl {
  bool (*hmacSha256)(const std::uint8_t* key, std::size_t keyLen,
                     const std::uint8_t* msg, std::size_t msgLen,
                     std::uint8_t out[kTagLen]) noexcept;
  void (*sha256)(const std::uint8_t* data, std::size_t len,
                 std::uint8_t out[kDigestLen]) noexcept;
  // Optional (may be null): per-node receipt signing. Until present, the core's
  // re-derivation — not a signature — remains the integrity guarantee.
  bool (*ed25519Sign)(const std::uint8_t* msg, std::size_t msgLen,
                      std::uint8_t* sigOut, std::size_t sigCap,
                      std::size_t* sigLen) noexcept;
};

// ---- Key resolver (out-of-band per-link keys; never embedded) ----------------
//
// Resolves a CRTA `keyId` to key material held in secure storage. The gate hands
// back a pointer it does not own and must not retain past the call.
struct KeyResolver {
  bool (*resolve)(void* ctx, const char* keyId,
                  const std::uint8_t** keyOut, std::size_t* keyLenOut) noexcept;
  void* ctx;                           // resolver-private (e.g. secure-element handle)
};

// ---- VTS policy (mirrors VtsPolicy) -----------------------------------------
//
// The deterministic evidence combiner: confidence = round(100 * weighted geometric
// mean of per-check reliabilities, in the log domain). Bounded, monotone, with
// intrinsic severity gating. Float here is a placeholder; a fixed-point variant may
// be required for bit-reproducibility across targets.
struct FamilyWeight {
  char  family[kMaxFamilyLen]; // the checkId prefix before the first '.'
  float weight;
};

struct VtsPolicy {
  float epsHard;       // reliability floor for a failed hard check
  float epsSoft;       // reliability for a failed soft check (epsHard << epsSoft)
  float rhoFloor;      // reliability floor for a passing check with margin 0
  float defaultWeight; // weight for a check family not present in `weights`
  // Fixed-capacity family->weight table (mirrors VtsPolicy.weights in the TS
  // verifier, where weightOf() keys on the checkId prefix). No heap: a bounded
  // array searched linearly; absent families fall back to `defaultWeight`.
  FamilyWeight weights[kMaxFamilies];
  std::size_t  weightCount;
};

// ---- Gate configuration ------------------------------------------------------
struct Config {
  VtsPolicy   vts;
  std::uint32_t fastPathBudgetMicros;  // advisory WCET budget for this call
  CryptoVtbl  crypto;                  // required (hmacSha256 + sha256 non-null)
  KeyResolver keys;                    // required when payloads carry a CRTA
};

// ---- Receipt the gate emits (mirrors AttestationReceipt) ---------------------
//
// `digest` is a non-keyed SHA-256 over the canonical receipt body: corruption-
// EVIDENCE, not authentication (forgeable). Authenticity would come from a future
// signature via CryptoVtbl::ed25519Sign; today the core re-derives instead.
//
// SERIALIZATION BOUNDARY: `inputHash` and `digest` are held here as RAW BYTES
// (kDigestLen each) — the native-friendly form. The wire contract
// (@workspace/verigate-contract AttestationReceipt) carries them as 64-char hex
// strings. A serializer at the uplink boundary lowercase-hex-encodes these two
// fields; nothing else in this struct is re-shaped. Field names otherwise track
// the contract one-for-one (receiptId, contractVersion, inputHash, codebookVersion,
// checksRun, verdict, confidence, latencyMicros, issuedAt, digest).
struct Receipt {
  char        receiptId[kMaxIdLen];           // contract: receiptId
  char        contractVersion[kMaxIdLen];     // contract: contractVersion
  std::uint8_t inputHash[kDigestLen];         // contract: inputHash (hex on the wire)
  char        codebookVersion[kMaxIdLen];     // contract: codebookVersion
  CheckResult checksRun[kMaxChecks];          // contract: checksRun
  std::size_t checkCount;                      // length of checksRun
  Verdict     verdict;                         // contract: verdict
  std::uint8_t confidence;                    // contract: confidence (0..100)
  std::uint32_t latencyMicros;                // contract: latencyMicros
  std::uint64_t issuedAtUnixMicros;           // contract: issuedAt (ISO-8601 on the wire)
  std::uint8_t digest[kDigestLen];            // contract: digest (hex on the wire)
};

// ---- Timing telemetry --------------------------------------------------------
struct Timing {
  std::uint32_t totalMicros;
  std::uint32_t budgetMicros;
  bool          withinBudget;                 // on THIS host/target, this call only
};

// ---- The hot-path entry point ------------------------------------------------
//
// Pure, synchronous, allocation-free. Runs the fixed check list, derives the
// verdict (hard => Rejected, else soft => Caveated, else Verified), computes the
// VTS confidence, and stamps the receipt digest. Determinism contract: identical
// `in` + identical `cfg` => identical `outReceipt` (modulo the measured latency in
// `outTiming`). Returns Status::Ok on success; on any non-Ok status `outReceipt`
// is left unmodified.
Status verify(const PayloadView& in,
              const Config& cfg,
              Receipt& outReceipt,
              Timing& outTiming) noexcept;

} // namespace abgate

#endif // ABGATE_ABGATE_HPP
