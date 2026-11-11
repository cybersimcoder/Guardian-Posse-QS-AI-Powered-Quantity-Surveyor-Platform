# Nucleus codec precision and offline qualification

## Product requirement

Codebook-to-codeword selection, encoding, decoding and evidence verification
must have explicit, reproducible mathematics offline as well as online.
Cryptographic validity, mathematical correctness, current authority and
intelligence provenance are different predicates. A signature must never
convert a failed calculation into a passing result.

The defensible customer advantage is independently reproducible byte recovery,
artifact-bound evidence and independent review. These tests do not establish
superiority over a named competitor or certify the entire product family.

## Implemented boundary

The shared Nucleus SDK's **Full lossless v2** path now:

- Validates ordered, finite byte-range centroids and finite entropy thresholds.
- Binds cached lookup tables to their rounded centroids and table digest.
  Restored/copy caches are checked against an independently rebuilt table.
  Stale, mutated and forged tables are rejected even if their codewords are
  individually within range.
- Splits GCQ segments at 16,384 input bytes, before the u16 token fields can
  overflow and before token serialization needs excessively large argument lists.
- Reads the output length as unsigned and checks its budget before expansion.
- Rejects unknown tokens, truncated fields, invalid back-references, inconsistent
  GCQ dimensions, invalid Huffman trees/padding, nonzero correction-mask padding,
  missing end markers and trailing bytes. V2 does not accept lossy legacy GCQ tokens.
- Verifies the recovered input digest. This digest is integrity evidence, not
  encryption or an enrolled-device signature.

`decodeFull(entries, packed, { maxOutputBytes })` defaults to **64 MiB** of declared
output. Consumers can lower the bound; increasing it is an explicit caller
decision. The precision check uses the actual input length as its decode budget.
Previously ignored malformed streams now fail; valid v2 streams remain supported.
Explicit legacy stream decoding is retained, but is not a lossless v2 acceptance.
The legacy field codec and approximate Fast path are not silently reclassified
as this Full path.

These are per-codec/action checks. They do not change firewalls, routes, network
isolation or authority on another cybersecurity product.

## Offline execution evidence

The exported `verifyFullCodecPrecision(entries, input)` executes two real Full
encodes, each rebuilding its lookup table, and two real decodes. It records:

- Exact input, encoded-stream, repeated-stream and recovered-byte SHA-256 hashes.
- Original and packed byte counts.
- Exact recovery, repeatable encoding and repeatable decoding.
- Unchanged input and Codebook state.
- A conjunction of those measured predicates, under
  `nucleus-full-precision-v1`.

Timing, random session IDs and model output do not enter this evidence. Its
Codebook entry checksum commits to the UTF-8 `JSON.stringify(entries)` preimage;
it is not interchangeable with the separately signed artifact digest.

The existing PCM4 acceptance runner uses this procedure for new cases. The
precision fields are included in the acceptance preimage and therefore bound by
its detached independent-review signature. Eligibility rechecks the individual
predicates and their hash/size consistency, rather than trusting `verified=true`
alone. Attestation checks the retained preimage and rejects failed/altered
precision evidence even when the supplied signature is cryptographically valid.

Nested precision keys are sorted in the shared preimage reconstruction so JSONB
reordering does not invalidate a signature after restart. Old signed records
are not rewritten or retroactively credited with these new measurements.
Their original scope and existing eligibility rules remain in place.

Acceptance remains an explicit admin operation with independent artifact,
reviewer and production-promotion authorities. A batch is now limited to **10 MiB
total**, not 100 individually permitted 10 MiB cases. Split larger workloads into
separate runs. This bounds submitted work; it does not prove zero event-loop
latency, hard real-time scheduling or cross-process CPU isolation.

## Tests and reproducibility

```sh
pnpm --filter @guardian-posse/nucleus-sdk run test
pnpm --filter @guardian-posse/nucleus-sdk run build
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/pcm4CodebookAcceptance.test.ts \
  src/services/pcm4CodebookAuthority.integration.test.ts \
  src/services/pcm4CodebookRegistry.test.ts
```

The database runner creates a disposable PostgreSQL cluster, never the
operational ledger. Test identities and signing keys are generated for fixtures;
production private identities are not used.

Coverage includes RFC 4231 HMAC case 1, frozen encoded-wire hashes, all 65,536
two-byte LUT inputs against an independent Hamming oracle for a fixed Codebook,
empty/odd/Unicode/NUL/all-byte fixtures, overlapping LZ, a 150,001-byte GCQ case,
malformed streams, stale caches and independently signed acceptance. Fresh child
processes with an empty inherited environment reproduce the same precision
evidence without a configured cloud service or offline model.

This is finite executable coverage on the workspace's Node/Linux runtime—not a
formal proof over all inputs, every possible Codebook, or every target platform.

## Remaining system qualification

| Boundary | Current meaning |
| --- | --- |
| Full codec mathematics | Executed and regression-tested locally for the documented fixtures |
| PCM4 acceptance | New precision evidence is bound into existing review/promotion checks |
| Independent signing | Existing distinct public trust roots/authorities preserved; no production private key copied |
| RTOS native execution and signatures | No new native target measurement or release-signature acceptance here |
| VeriGate end-to-end math/authority admission | Not established by a codec acceptance signature |
| Sovereign144 participation | Not established by a local calculation or presence of an environment key |
| Mac/Pi installation | Not changed; rebuilt source libraries are not a qualified native delivery |
| Offline model intelligence | Existing model runtimes are not reconfigured or qualified by these checks |

For offline models, preserve actual intelligence but keep model suggestions
separate from deterministic calculations and approval. Record the exact model
weights/tokenizer/runtime, inference settings, input provenance and output
commitment in the applicable intelligence evidence. Temperature zero alone does
not guarantee identical model output across devices or runtime upgrades. Models
cannot approve Codebooks, alter trusted constants, waive failed math, or claim
Sovereign/RTOS authority. Qualify actual model-backed decisions and native
execution separately before making an end-to-end verified claim.

Rebuilding native/customer media, verifying its release signatures and testing
the frozen vectors on each selected Mac/Pi runtime remain separate release work.
