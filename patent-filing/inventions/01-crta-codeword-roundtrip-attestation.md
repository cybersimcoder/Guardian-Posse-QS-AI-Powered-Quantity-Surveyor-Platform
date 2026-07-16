# Invention Disclosure — Codeword Round-Trip Attestation (CRTA)

## 1. Title
Keyed round-trip attestation of a codebook-decoded payload binding the decoder's
codebook identity to the codeword bits actually consumed — with session-epoch binding,
PUF-keyed normalization, biometric binding, decode receipt, hash-agile MAC selection,
and rotor-state geometric binding.

## 2. Status
Stage: submitted (USPTO filed 2026-07-07). (Mirror `STATUS.md`.)

## 3. Inventor(s) & assignee
- Inventor(s): James Michael Collins
- Conception date: 2026-06-20 (base CRTA); 2026-07-07 (session-epoch, rotor, decode receipt, hash-agile extensions)
- Assignee: Guardian Posse, LLC (confirm assignment)

## 4. Field of the invention
Data integrity / authentication for systems that transmit data as compact
**codewords** decoded against a shared **codebook** (e.g. dictionary/codebook
compaction of telemetry on constrained links), extended to session-bound,
hardware-bound, biometric-bound, and algorithm-agile variants.

## 5. Background / problem
In codebook-based compaction, a payload is transmitted as codeword bits and
reconstructed by looking those bits up in a codebook of a particular id/version.
A conventional checksum or signature over the *decoded* payload verifies that the
decoded bytes are internally consistent — but it does **not** detect a
**codebook-substitution / drift** fault: if the decoder uses the wrong codebook
version, the same codeword bits decode to a *different but structurally valid*
payload. That payload can pass schema, range, and checksum validation while being
silently wrong. The danger is a confident-but-wrong reconstruction at the edge.

Beyond codebook drift, additional threat vectors exist that the base CRTA tag
does not address:

- **Cross-session replay.** A captured CRTA chain from a prior session can be
  re-submitted to a verifier that tracks only a shared key, with no per-session
  distinguisher in the tag material.
- **Hardware impersonation.** An attacker who obtains the shared symmetric key
  can forge tags without physical access to the encoding device.
- **Operator-identity bypass.** Even with hardware binding, tags computed without
  an authorized operator present cannot be distinguished from those computed under
  proper supervision.
- **Algorithm downgrade.** A fixed HMAC-SHA256 implementation cannot migrate to
  stronger functions (SHA-384, SHA-512) required by CNSA 2.0 policy without a
  breaking protocol change.
- **Geometric-state absence.** In telemetry streams carrying kinematic data (e.g.
  pose, orientation, sensor quaternions), the CRTA tag does not bind the geometric
  configuration of the source block to the chain, leaving the chain vulnerable to
  block-substitution attacks that swap source blocks with identical norm values.

## 6. Summary of the invention

### 6a. Base CRTA (original)
The encoder stamps each codeword block with a compact **keyed** tag computed over
the tuple *(codebook id, codebook version, codeword bits, block sequence)*. At the
decode window the verifier **recomputes** the tag from the codeword it actually
consumed and the codebook it believes it used, and accepts only if the two tags
agree. Because the tag is keyed (HMAC), an attacker without the shared key cannot
forge a matching tag, so a substituted/drifted codebook or a tampered codeword is
caught **even when the result decodes to a structurally valid payload**. The
sequence number binds ordering and resists block replay. An optional chained variant
includes the preceding block's tag as a fifth field, so deletion/insertion/replay
of any block is detectable without per-stream verifier state beyond one tag.

### 6b. Session-epoch binding (new extension — T001)
A session identifier is generated at session initialization from a timestamp and
cryptographic entropy. A session key is derived from the session identifier and a
device identifier via HMAC. The session identifier is embedded as an explicit field
in the HMAC material of every `normCrtaTag` computation. A verifier that re-derives
the chain from a different session identifier produces a different tag sequence and
immediately detects the cross-session replay. The session resets the chain log,
prevNormCrtaTag, prevRotorCrtaTag, and PCM state, so a captured chain from a prior
session cannot be grafted onto the current session without detection.

### 6c. PUF-keyed normalization and biometric binding (new extension — PCM-IV/XIV)
In a PUF-keyed embodiment, the HMAC key is not a provisioned symmetric key but a
**physically unclonable function (PUF)** key derived from the hardware identity of
the encoding device. This binds the tag to a physical property of the device: an
attacker who copies the software and key material but not the physical hardware
cannot produce matching tags because the PUF key is not extractable.

In a biometric-bound variant, the PUF key is further derived from an operator
biometric hash via HMAC, so the tag authenticates simultaneously: the codebook
identity, the session epoch, the hardware device, and the biometric identity of
the authorized operator present at encode time.

### 6d. Decode receipt tag (new extension — T002)
After decoding a codeword block and producing decoded bytes, the decoder computes
a **decode receipt tag** as a keyed message authentication code over a canonical
serialization of *(session identifier, codebook identifier, codeword bits, block
sequence, decoded bytes, receipt timestamp)*. The decode receipt tag closes the
full encode→decode round-trip attestation loop: the encoder's CRTA tag proves
codebook-identity binding at encode time; the decode receipt tag proves that the
specific decoder, in the identified session, produced the specific decoded bytes
from those specific bits at the indicated time. The two tags together provide a
tamper-evident bilateral receipt for the entire encode→decode pipeline.

### 6e. Hash-agile CRTA / HACR (new extension — PCM-XL / #60)
The keyed message authentication code function is made algorithm-agile: either
HMAC-SHA256, HMAC-SHA384, or HMAC-SHA512 may be selected, with the selected
algorithm identified by a short prefix prepended to the tag output. A verifier
auto-detects the algorithm from the prefix and applies the identified function for
tag recomputation. This enables migration to CNSA 2.0–required SHA-384/512
strength without a breaking change to the tag wire format or protocol structure.
The per-record algorithm identifier also enables mixed-algorithm streams during a
transition period, and permits auditors to determine the algorithm used for any
historical tag without out-of-band configuration.

### 6f. Rotor CRTA — geometric state binding (new extension — Invention #37)
In streams carrying kinematic or orientation data, the source block contains
floating-point components representing a physical orientation (e.g. pose quaternion,
joint rotation, sensor attitude). The encoder extracts four float32 components from
the source block, computes their Euclidean norm, and produces a **unit-normalized
vector** (a point on the unit 3-sphere S³). A **null-rotor guard** detects the
degenerate configuration [1, 0, 0, 0] (scalar component > 0.9999, all vector
components < 10⁻⁴ in absolute value) and assigns a sentinel string, refusing to
advance the rotor chain on degenerate input. When not null, the encoder computes a
**rotor keyed tag** as HMAC over *(preceding rotor tag, unit-normalized vector hex,
block sequence, SHA-256 of source block)* using the session key. The rotor CRTA
chain is a second, independent chain over geometric state, running in parallel with
the normCrtaTag chain over payload content. A block-substitution attack that
replaces a source block with another having the same Hamming norm but a different
orientation is caught by the rotor CRTA chain because the unit-normalized vectors
differ.

## 7. Detailed description (the actual method)

### 7a. Base CRTA
Implemented in `lib/verigate-contract/src/crta.ts`, function `codewordTag`, and
checked at the edge in `lib/verigate-edge/src/checks.ts` (`checkCodewordRoundtrip`).

Tag computation (deterministic; encoder and verifier compute the identical tag
from identical inputs):

```
tag = HMAC-SHA256( key,  Canonical({
        codebookId,        // identity of the codebook
        codebookVersion,   // version of the codebook
        bits,              // the codeword block consumed by the decoder
        sequence           // monotonic block sequence number
}) )
```

Optional chained variant adds `prevTag: tag_{N-1}` as a fifth canonical field.

### 7b. Session-epoch binding
Implemented in `artifacts/api-server/src/routes/neurpac-c2.ts`, `initSession()`.

```
sessionId   = SHA256(concat("session-", timestamp, "-", entropy)).slice(0, 16)
sessionKey  = HMAC-SHA256(hex(sessionId), hex(deviceId))

normCrtaTag = HMAC-SHA256(PUFKey, hex(Canonical({
                codebookId, bits, seq,
                normH,           // Hamming weight of source block
                prev,            // prevNormCrtaTag (chain binding)
                sessionId        // epoch binding (T001)
              })))
```

Cross-session replay detection: if an adversary submits a captured chain from
session S₁ to a verifier in session S₂, the sessionId field in the HMAC material
differs, producing a different tag sequence. The verifier's recomputed tag will
not match the captured tag.

### 7c. PUF-keyed normalization and biometric binding
```
activePUFKey = biometricHash
  ? HMAC-SHA256(hex(biometricHash), hex(deviceId))   // biometric-bound PUF key
  : PUF_KEY                                           // device-only PUF key

normCrtaTag = HMAC-SHA256(activePUFKey, hex(Canonical({...sessionId...})))
```

### 7d. Decode receipt tag
Implemented in `artifacts/api-server/src/routes/neurpac-c2.ts`, decode path.

```
decodeReceiptTag = HMAC-SHA256(PUF_KEY, hex(Canonical({
  sessionId,
  codebookId,
  bits,           // same codeword bits that were encoded
  seq,            // block sequence number
  bytesHex,       // decoded bytes as hex string
  receivedAtMs    // receipt wall-clock timestamp (ms since epoch)
})))
```

### 7e. Hash-agile CRTA (HACR)
Implemented in `artifacts/api-server/src/lib/audit-integrity.ts`.

```
algId    = one of: "HMAC-SHA256" | "HMAC-SHA384" | "HMAC-SHA512"
tagBytes = HMAC_ALG(key, Canonical({codebookId, codebookVersion, bits, sequence}))
wireTag  = algId || ":" || hex(tagBytes)

// Verify:
[algId, hexTag] = wireTag.split(":")
recomputed = HMAC_ALG(key, Canonical({...}))   // algId selects the function
accept iff hex(recomputed) === hexTag
```

### 7f. Rotor CRTA
Implemented in `artifacts/api-server/src/routes/neurpac-c2.ts`, `pcmEncode()`.

```
rotorF32 = [sourceBytes.readFloatLE(0..12)]          // 4 float32 components
norm     = sqrt(sum(v² for v in rotorF32)) || 1
rotorComponents = rotorF32 / norm                    // unit-normalize to S³
rotorHex = hex(pack(rotorComponents, float32_LE))

isNullRotor = rotorComponents[0] > 0.9999
           && |rotorComponents[1]| < 1e-4
           && |rotorComponents[2]| < 1e-4
           && |rotorComponents[3]| < 1e-4

sourceHash = SHA-256(sourceBytes)

rotorCrtaTag = isNullRotor
  ? "null-rotor-chain-not-started"
  : HMAC-SHA256(sessionKey, hex(Canonical({
      prevTag:    prevRotorCrtaTag,
      rotorHex:   rotorHex,
      sequence:   frame.seq,
      sourceHash: sourceHash
    })))

if (!isNullRotor) prevRotorCrtaTag = rotorCrtaTag
```

## 8. Example embodiment
A smart-meter gateway compacts AMI telemetry into codewords against codebook
`ami-v7`. The encoder emits, per block, the codeword bits plus
`tag = HMAC(key, canonical(ami, v7, bits, n))`. A downstream verifier loaded with
codebook `ami-v6` (drifted) decodes the same bits to a valid-looking but wrong
reading; its recomputed tag uses `v6` and therefore differs from the transmitted
`v7` tag → the block is rejected before the wrong reading is trusted.

In a NeurPac C2 telemetry stream, each encode call additionally produces:
- `normCrtaTag`: session-bound, PUF-keyed, chained over payload norm
- `rotorCrtaTag`: geometric-bound, session-keyed, chained over unit-quaternion
- `decodeReceiptTag`: decode-window receipt binding decoded bytes + timestamp

## 9. Candidate claims (DRAFT — for attorney to refine)

### Original claims (base CRTA)
**Independent (method):** A method for verifying a codebook-decoded payload,
comprising: receiving a codeword block and an associated keyed tag; recomputing
the tag at a verifier using the verifier's codebook identity and consumed bits;
accepting only on tag match. Dependent: HMAC-SHA256; monotonic sequence; chained
prevTag; combined trust score.

### New claims (session-epoch binding)
**Independent:** A method comprising: generating a session identifier; deriving a
session key from the session identifier and a device identifier; computing
session-bound tags including the session identifier in HMAC material; detecting
cross-session replay on session-identifier mismatch. **Dependent:** PUF key
derivation; biometric PUF binding.

### New claims (decode receipt)
**Independent:** A method comprising: at a decoder, computing a decode receipt tag
as HMAC over (sessionId, codebookId, bits, seq, decodedBytes, timestamp); emitting
the receipt tag as bilateral attestation closing the encode→decode loop.

### New claims (hash-agile CRTA)
**Independent:** A method comprising: selecting from {HMAC-SHA256, HMAC-SHA384,
HMAC-SHA512}; prepending algorithm identifier to tag; verifying by reading prefix
and applying identified algorithm; supporting algorithm migration without protocol
restructuring.

### New claims (rotor CRTA)
**Independent:** A method comprising: extracting float32 components from source
block; unit-normalizing to S³; detecting null-rotor sentinel; computing geometric
keyed tag over (prevTag, rotorHex, seq, sourceHash) using session key; advancing
chain only on non-null rotor.

## 10. Novelty — what is believed new

### Base CRTA
Binding the **codebook identity/version** and the **specific consumed codeword
bits** into one keyed tag, evaluated at the decode window, to detect
*codebook-substitution faults that produce structurally valid payloads* — a
failure mode that payload-level signatures and checksums do not address.

### Session-epoch binding
Embedding a cryptographically fresh session identifier into every CRTA tag's HMAC
material such that a chain captured in one session cannot be replayed in another —
without requiring any stateful server-side session ledger at the verifier.

### PUF-keyed normalization
Deriving the HMAC key from a physically unclonable function rather than a
provisioned symmetric key, binding the attestation to a specific physical hardware
instance while preserving the HMAC-recompute verification structure.

### Biometric PUF binding
Further deriving the PUF key from an operator biometric hash, creating a three-way
binding of (hardware identity, operator identity, session epoch) within a single
keyed tag that is re-derivable by a verifier holding the PUF key and biometric hash.

### Decode receipt tag
Closing the encode→decode loop with a verifier-side receipt that binds the decoded
bytes and timestamp to the session and codebook identity, providing a bilateral
tamper-evident record of the complete encode→decode pipeline — distinct from prior
art that terminates attestation at the codeword/tag transmission boundary.

### Hash-agile CRTA
Encoding the algorithm identifier as a structural prefix of the tag wire format,
enabling per-record algorithm auto-detection and mixed-algorithm streams during
algorithm migration — distinct from protocol-level algorithm negotiation and from
per-connection algorithm agreement.

### Rotor CRTA
Binding a unit-normalized geometric state (quaternion extracted from kinematic
source data) into a parallel HMAC chain, with a null-rotor sentinel preventing
degenerate configurations from breaking chain continuity — a construction specific
to orientation-bearing telemetry streams.

## 11. Known / suspected prior art to discuss with counsel
HMAC (RFC 2104); AEAD associated-data binding; message sequence numbers for replay
protection; codebook/dictionary compression generally; physically unclonable
functions (PUF) as key sources; biometric key derivation; hash-agile protocol
design (TLS cipher suite negotiation); quaternion normalization in computer
graphics. The attorney must assess whether binding codebook id+version+bits as
keyed associated data at decode time is non-obvious over AEAD associated-data
practice, and whether the session-epoch, PUF, biometric, and geometric-state
extensions are non-obvious over the cited art individually and in combination.

## 12. Enablement & best mode
Fully enabled by the cited sources:
- `lib/verigate-contract/src/crta.ts` — base CRTA tag function
- `lib/verigate-edge/src/checks.ts` — edge verification
- `artifacts/api-server/src/routes/neurpac-c2.ts` — session-epoch, PUF, biometric,
  rotor CRTA, and decode receipt implementations
- `artifacts/api-server/src/lib/audit-integrity.ts` — hash-agile CRTA (HACR)

Best mode: HMAC-SHA256 (upgradable to HMAC-SHA384 via HACR) over canonical JSON of
the tuple fields; per-link keys provisioned out of band; session identifier derived
from timestamp + entropy at session init; PUF key from device identity; biometric
key from operator hash; rotor components extracted as float32 from source block;
null-rotor sentinel at scalar > 0.9999 and vector < 1e-4.

Production note: in the current prototype the `bits` are synthetic stand-ins (not
real NeurPac codewords), the demo PUF key is co-located with the encoder/verifier,
and the biometric hash is a synthetic operator identifier. A real deployment
provisions per-link keys out of band and integrates the encoder's real codeword
emission and hardware PUF.

## 13. Drawings needed
- **FIG. 1** Block diagram: encoder (codebook → codeword + tag) → link → verifier
  (recompute tag → compare → accept/reject).
- **FIG. 2** Flowchart of the decode-window check.
- **FIG. 3** Illustration of the codebook-substitution fault (same bits, two
  codebooks, two payloads, one tag mismatch).
- **FIG. 4** Chained-tag embodiment (blocks N-1, N, N+1 with prevTag binding).
- **FIG. 5** Session-epoch binding (session init, normCrtaTag material with
  sessionId field, cross-session replay detection).
- **FIG. 6** Decode receipt tag (decoder producing receipt after decode, bilateral
  encode/decode attestation pair).
- **FIG. 7** Hash-agile CRTA tag format (algorithm selector, prefix||tag wire
  format, per-record auto-detection).
- **FIG. 8** Rotor CRTA (float32 extraction → S³ normalization → null-rotor guard
  → rotor keyed tag chain).

## 14. Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Base CRTA method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The AtomBeam VeriGate page publicly describes the mechanism. | CRTA keyed-HMAC tag, chain binding (prevTag), round-trip attestation protocol | James Michael Collins |
| 2026-07-07 | Session-epoch binding (T001), PUF-keyed normCrtaTag, biometric PUF binding (PCM-XIV), rotor CRTA (#37), decode receipt tag (T002), and hash-agile CRTA (HACR / PCM-XL / #60) implemented and committed to the monorepo; NeurPac C2 demo page publicly accessible. | All extensions in §6b–§6f | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins
**2026-06-20** for base CRTA and **2026-07-07** for the extensions. A U.S.
non-provisional application (or continuation/CIP) must be filed by **2027-06-20**
(base) / **2027-07-07** (extensions) to preserve domestic rights. International
(PCT) filings have no grace period — consult counsel immediately if PCT coverage is
desired. A continuation-in-part (CIP) adding the §6b–§6f claims is the recommended
path; consult counsel on whether the base CRTA independent claims provide adequate
support for the extension dependents.

## 15. Honest scope limits
- Requires encoder cooperation (encoder must emit the tag) and a shared key or PUF
  key — authenticates a binding under a shared or hardware secret, not a public-key
  signature.
- Does not integrate any third-party compaction SDK in the prototype; `bits` are
  synthetic stand-ins.
- Session-epoch binding prevents cross-session replay but not within-session replay
  (the sequence number and prevTag chain address within-session replay).
- Rotor CRTA binds geometric state from the source block; if the source block does
  not carry meaningful orientation data (e.g. it is pure payload without kinematic
  components), the extracted quaternion is a hash of data values rather than a
  physical orientation, which preserves the integrity property but not the
  geometric-state semantics.
- Hash-agile CRTA selects from a finite algorithm set; the algorithm prefix does not
  provide post-quantum security by itself — that requires KMAC or ML-KEM key
  agreement.
- PUF key and biometric key derivation are demonstrated with software surrogates
  in the prototype; hardware PUF integration and biometric capture are deployment
  concerns outside the scope of this disclosure.
