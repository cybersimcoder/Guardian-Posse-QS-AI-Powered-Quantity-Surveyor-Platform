# Invention Disclosure — Codeword Round-Trip Attestation (CRTA)

## 1. Title
Keyed round-trip attestation of a codebook-decoded payload binding the decoder's
codebook identity to the codeword bits actually consumed.

## 2. Status
Stage: disclosure-ready. (Mirror `STATUS.md`.)

## 3. Inventor(s) & assignee
- Inventor(s): James Michael Collins
- Conception date: 2026-06-20
- Assignee: Guardian Posse, LLC (confirm assignment)

## 4. Field of the invention
Data integrity / authentication for systems that transmit data as compact
**codewords** decoded against a shared **codebook** (e.g. dictionary/codebook
compaction of telemetry on constrained links).

## 5. Background / problem
In codebook-based compaction, a payload is transmitted as codeword bits and
reconstructed by looking those bits up in a codebook of a particular id/version.
A conventional checksum or signature over the *decoded* payload verifies that the
decoded bytes are internally consistent — but it does **not** detect a
**codebook-substitution / drift** fault: if the decoder uses the wrong codebook
version, the same codeword bits decode to a *different but structurally valid*
payload. That payload can pass schema, range, and checksum validation while being
silently wrong. The danger is a confident-but-wrong reconstruction at the edge.

## 6. Summary of the invention
The encoder stamps each codeword block with a compact **keyed** tag computed over
the tuple *(codebook id, codebook version, codeword bits, block sequence)*. At the
decode window the verifier **recomputes** the tag from the codeword it actually
consumed and the codebook it believes it used, and accepts only if the two tags
agree. Because the tag is keyed (HMAC), an attacker without the shared key cannot
forge a matching tag, so a substituted/drifted codebook or a tampered codeword is
caught **even when the result decodes to a structurally valid payload**. The
sequence number binds ordering and resists block replay.

## 7. Detailed description (the actual method)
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

- `Canonical(...)` is a canonical (stable key order) JSON serialization
  (`lib/verigate-contract/src/canonical.ts`) so the byte string hashed is
  reproducible across encoder and verifier.
- `HMAC-SHA256` is the keyed MAC (`lib/verigate-contract/src/hmac.ts`).
- Acceptance condition: `recomputed_tag === transmitted_tag`.

Fault model caught: (a) codebook id/version mismatch (substitution/drift),
(b) tampered codeword bits, (c) out-of-order / replayed block (via `sequence`),
**under a shared secret**. It detects forgery of the binding, not merely random
corruption (a plain checksum already catches random corruption).

## 8. Example embodiment
A smart-meter gateway compacts AMI telemetry into codewords against codebook
`ami-v7`. The encoder emits, per block, the codeword bits plus
`tag = HMAC(key, canonical(ami, v7, bits, n))`. A downstream verifier loaded with
codebook `ami-v6` (drifted) decodes the same bits to a valid-looking but wrong
reading; its recomputed tag uses `v6` and therefore differs from the transmitted
`v7` tag → the block is rejected before the wrong reading is trusted.

## 9. Candidate claims (DRAFT — for attorney to refine)
**Independent (method):** A method for verifying a codebook-decoded payload,
comprising: receiving a codeword block and an associated keyed tag, the keyed tag
having been computed by an encoder as a keyed message authentication code over a
canonical serialization of (a codebook identifier, a codebook version, the
codeword block, and a block sequence number); recomputing, at a verifier holding
a shared secret, a keyed message authentication code over a canonical
serialization of (the codebook identifier and version the verifier used to
decode, the codeword block consumed, and the block sequence number); and
accepting the decoded payload only when the recomputed code equals the received
keyed tag.

**Dependent:** wherein the keyed code is HMAC-SHA256; wherein the sequence number
is monotonic and a mismatch or non-monotonic sequence causes rejection; wherein
acceptance of the codeword round-trip check is combined with one or more
independent checks (schema, range, corruption) into a single trust score;
wherein the shared secret is provisioned per-link out of band.

## 10. Novelty — what is believed new
Binding the **codebook identity/version** and the **specific consumed codeword
bits** into one keyed tag, evaluated at the decode window, to detect
*codebook-substitution faults that produce structurally valid payloads* — a
failure mode that payload-level signatures and checksums do not address. The
combination is specific to codebook/dictionary-decoded transports.

## 11. Known / suspected prior art to discuss with counsel
HMAC (RFC 2104); authenticated encryption / AEAD associated-data binding; message
sequence numbers for replay protection; codebook/dictionary compression
generally. The attorney must assess whether binding *codebook id+version+bits* as
keyed associated data at decode time is non-obvious over AEAD associated-data
practice.

## 12. Enablement & best mode
Fully enabled by the cited source. Best mode: HMAC-SHA256 over canonical JSON of
the four fields; per-link keys provisioned out of band; sequence monotonic per
stream. Production note: in the current prototype the `bits` are synthetic
stand-ins (not real NeurPac codewords) and the demo key is co-located with the
encoder/verifier — a real deployment provisions per-link keys out of band and
integrates the encoder's real codeword emission.

## 13. Drawings needed
- Block diagram: encoder (codebook → codeword + tag) → link → verifier
  (recompute tag → compare → accept/reject).
- Flowchart of the decode-window check.
- Illustration of the codebook-substitution fault (same bits, two codebooks,
  two payloads, one tag mismatch).

## 14. Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The AtomBeam VeriGate page (`artifacts/atombeam-grid`) publicly describes the mechanism. | CRTA keyed-HMAC tag, chain binding (prevTag), round-trip attestation protocol | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. International (PCT) filings have no grace period — consult counsel immediately if PCT coverage is desired.

## 15. Honest scope limits
Requires encoder cooperation (it must emit the tag) and a shared key — it
authenticates a binding under a shared secret, it is not a public-key signature.
It does not integrate any third-party compaction SDK in the prototype; `bits` are
synthetic. It detects the bound faults; it is not a general correctness proof of
the decoder.
