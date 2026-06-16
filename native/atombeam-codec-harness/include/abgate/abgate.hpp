// abgate.hpp — Freestanding VeriGate edge-gate interface (RTOS side).
//
// SCOPE / HONESTY (read this first):
//   * This header IS implemented (see src/abgate.cpp) and IS wired into the repo's
//     verification gate: src/abgate.cpp is compiled under the same freestanding
//     strict-conformance flags as the codec core and its undefined-symbol / header
//     allowlists are enforced by tools/run_gate.sh, and the hosted harness runs the
//     gate on sample payloads and checks the resulting verdicts. That proves a
//     portability BOUNDARY + verdict correctness on the BUILD HOST ONLY.
//   * It claims NOTHING about running on, or being certified for, any RTOS. Passing
//     the freestanding gate means the core has no hidden heap/OS/libc dependency on
//     this host — it is a necessary precondition for an RTOS port, not the port and
//     not a certification. No on-target execution, timing, or accreditation is
//     implied.
//   * The design mirrors abcodec.hpp's freestanding discipline: depends only on the
//     freestanding headers <cstdint>/<cstddef>, declares no dynamic allocation, no
//     locks, no files, no OS service, and no hidden statics on the hot path.
//   * Crypto AND the two transcendental math primitives (ln/exp, used only by the
//     VTS combiner) are INJECTED by the caller (see CryptoVtbl / MathVtbl) so the
//     gate core links no libc/libm at the boundary and the target supplies its own
//     (FIPS / hardware / secure-element) implementations. The reference HMAC/SHA are
//     the same non-FIPS software primitives the reference codec uses unless replaced.
//   * The freestanding core does NOT read a wall clock (no OS): it cannot measure
//     its own latency. `latencyMicros`/`Timing` are left at 0 on target; real WCET
//     must be measured by the integrator on the actual hardware.
//
// This header is the C++ analogue of the TypeScript edge verifier
// (lib/verigate-edge): runChecks -> deriveVerdict -> computeVts -> stamped receipt.
// Field names intentionally track @workspace/verigate-contract so the wire contract
// stays the single source of truth across host and target. The check FAMILIES,
// verdict rule, and VTS math mirror the TS reference; the digest/inputHash preimage
// uses a native canonical form (self-consistent on target — it is NOT required to be
// byte-identical to the host JSON canonicalizer, since cross-tier trust comes from
// the core's independent re-derivation and the keyed CRTA, not from matching the
// edge's non-keyed digest). The bundled check set is a REFERENCE battery, not
// AtomBeam's proprietary production checks.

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
inline constexpr std::size_t kMaxVersions    = 8u;   // accepted codebook versions / id
inline constexpr std::size_t kMaxRules       = 8u;   // cross-field consistency rules
inline constexpr std::size_t kCanonCap       = 4096u;// canonical preimage buffer cap

// The wire-contract version this gate implements. Mirrors CONTRACT_VERSION in
// @workspace/verigate-contract; bump in lockstep with the TS constant.
inline constexpr const char* kContractVersion = "0.1.0";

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

// ---- Math injection (keeps the gate core free of libm) ----------------------
//
// The VTS combiner is a weighted geometric mean in the log domain, so it needs
// ln and exp. Rather than link libm (which would break the freestanding boundary
// and the undefined-symbol allowlist), the caller injects them — symmetric with
// CryptoVtbl. The host harness supplies std::log/std::exp; a target supplies its
// own (libm, a CORDIC/poly approximation, or a hardware unit). Double precision
// mirrors the TS reference (Math.log/Math.exp) so the confidence agrees.
struct MathVtbl {
  double (*ln)(double x) noexcept;     // natural log; domain x ∈ (0,1]
  double (*exp)(double x) noexcept;    // e^x; argument is <= 0 here
};

// ---- Node acceptance config (the local registry; mirrors registry.ts) -------
//
// Provisioned to the decoder node out of band: which codebooks/versions it accepts
// and the expected schema of each decoded stream. All fixed-capacity, no heap.
enum class PredOp : std::uint8_t { Lt = 0, Lte = 1, Gt = 2, Gte = 3, Eq = 4, Ne = 5 };

struct FieldSpec {
  const char* name;            // not owned; NUL-terminated
  FieldType   type;            // expected decoded type
  bool        hasMin; double min;
  bool        hasMax; double max;
  Severity    rangeSeverity;   // severity when outside [min,max] (typically Hard)
};

// A relational predicate over one numeric decoded field (cross-field rules only).
struct FieldPredicate {
  const char* field;           // not owned
  PredOp      op;
  double      value;           // numeric comparison operand
};

// Cross-field consistency rule: fires (fails) when `ifP` holds but `thenP` does not.
struct ConsistencyRule {
  const char*    checkId;      // not owned; e.g. "consistency.supersonic-lowalt"
  Severity       severity;
  FieldPredicate ifP;
  FieldPredicate thenP;
};

struct SchemaSpec {
  const char* schemaId;        // not owned
  const FieldSpec* fields;     std::size_t fieldCount;
  const char* const* required; std::size_t requiredCount;  // required field names
  bool        hasExpectedBytes; std::size_t expBytesMin; std::size_t expBytesMax;
  const ConsistencyRule* rules; std::size_t ruleCount;
};

struct CodebookSpec {
  const char* codebookId;            // not owned
  const char* const* versions;       // accepted versions
  std::size_t versionCount;          // <= kMaxVersions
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
  MathVtbl    math;                    // required (ln + exp non-null)
  KeyResolver keys;                    // required when payloads carry a CRTA
  // Local registry the node was provisioned with (see registry.ts). Pointers are
  // not owned and must outlive the call. Empty sets are allowed (the dependent
  // checks then degrade to informational skips, exactly like the TS verifier).
  const CodebookSpec* codebooks; std::size_t codebookCount;
  const SchemaSpec*   schemas;   std::size_t schemaCount;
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
