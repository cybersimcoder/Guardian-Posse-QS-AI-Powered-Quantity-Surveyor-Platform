---
name: Nucleus field evidence trust
description: Durable trust and crash-recovery rules for signed Nucleus field receipts used as suggested CMMC evidence.
---

Production Nucleus field evidence requires administrator-enrolled Ed25519 public keys, retained historical credential records, and separate monotonic heartbeat and receipt streams. A sequence retry is safe only when it exactly matches the previously accepted signed event; altered sequence reuse must fail.

Canonical stream membership must not substitute for authenticating the exact
historical rows returned to an evidence reader.

**Why:** A separately loaded approval or result can differ from the bytes checked
by an earlier chain traversal. A valid stream ID list does not authenticate those
later row values.

**How to apply:** Verify each returned canonical row's keyed integrity as well as
the full stream and exact job/admission/result bindings. Keep historical
authentication separate from current execution authority.

## Requested Pi 1 encoder placement

The user wants the production encoder on Sovereign Pi 1 whenever it is active,
with a complete encoder/decoder round trip and compression remaining available.
This is a requested product requirement, not evidence of installed placement.

**Why:** The user explicitly requested Pi 1 encoder placement and continuous
compression availability rather than treating an API-host example as the
production device path.

**How to apply:** Preserve Pi 1's existing identity and distinguish actual
encoder execution, exact restoration, receiver acceptance and availability.
Clarify whether the input originates on Pi 1 or is approved to leave the Hub
before transferring raw Hub payloads. Any alternate compression path must be
explicitly identified, never represented as a verified Pi 1 round trip.

Use the existing Mac Hub as the first hosted Nucleus publisher, not a cloud process presented as Mac/Pi telemetry.

**Why:** The operator explicitly selected the existing Mac Hub for the real signed feed. Its local owner and hosted account are distinct; the Pi-specific owner-binding proof does not establish a Mac binding.

**How to apply:** Preserve the existing native keys and local primary, obtain explicit hosted-account public-key enrollment, and activate a separate mirror only after inspecting the installed runtime and supervision. Enrollment is not hardware identity proof or live delivery; require fresh signed native events and hosted owner-scoped retained readback.

Node-signature verification and Hub-chain verification are distinct claims. The former proves that the enrolled field credential signed the canonical event. The latter proves that the Hub placed that event into its own domain-separated HMAC chain. Neither claim proves confidentiality, encryption, CUI flow control, or CMMC certification.

Only a stored receipt re-verified against its historical credential, fingerprint, predecessor, and Hub tag may be labeled Hub-verified. Administrator-uploaded JSON remains explicitly unverified and must never be silently promoted.

For a Mac Hub, encoder and decoder identities must be distinct and non-rotating. Private PEM belongs in the logged-in user's Keychain; public PEM/enrollment requests and owner-only sequence state can be provisioned automatically, but enrollment still requires a separate operator decision. Incomplete identity bundles must fail closed rather than silently creating replacements.

A local Keychain-to-public-record correspondence match does not establish which signer a running server uses, receiver enrollment, or authenticated dashboard ownership. Keep these claims separate; do not promote a local match into receiver acceptance.

Minimized read-only publisher checks must leave protected status unknown when
they lack authorization. Never collect a field API token, weaken authentication
or make mirror counters public merely to complete such a check.

**Why:** The SDK intentionally separates public health from protected publisher
status. Reachable health and unavailable mirror status can coexist; neither
establishes a running signing key or hosted enrollment.

**How to apply:** Inspect public records without copying live credential state,
label node-ID matches as reported correspondence only, and obtain enrollment
and retained-receipt evidence through separately authorized readback.

Delivery counters must advance only after a bounded, stream-appropriate receiver
acknowledgement, never on HTTP success alone. Redirects are not receiver admission.

**Why:** A misrouted API request can receive HTTP 200 from an HTML/login fallback
without storing any signed event. Committing the sender's sequence on that response
would discard replayable evidence while reporting successful delivery.

**How to apply:** Reject malformed, oversized, negative, or unrelated acknowledgements;
retain the exact signed pending event for retry. An acknowledgement remains a
transport claim, distinct from independently re-verifying the retained receipt.

Verified periodic observations use independent genesis-bound codec sessions;
they do not claim a continuous cross-observation CRTA chain.

**Why:** The field decoder verifies complete genesis-bound payloads. Reusing an
encoder chain across partial payloads would fail subsequent observations; trusting
an arbitrary incoming predecessor instead would weaken the genesis boundary.

**How to apply:** Preserve the operator's existing manual session and durable
signed-event counters. Use the node receipt streams and retained Hub chain for
cross-observation evidence, not an invented continuous payload-chain claim.

Compression economics must use measured transport bytes, not codeword reduction.
Permit negative net savings rather than replacing expansion with zero.

**Why:** A field representation may retain original bytes and governance metadata
alongside its codewords. Symbol reduction can therefore coexist with a larger
transport payload, which cannot support a bandwidth-savings or value-pricing claim.

**How to apply:** Name the measured envelope precisely, separate codeword metrics
from net transport metrics, and keep codec integrity distinct from compression
efficiency. A matching digest is also not receiver-verified VeriGate acceptance.

Keep NC2 host-component receipt acceptance separate from VeriGate telemetry,
generated-codebook CRTA, native RTOS admission and installation readiness.
Distinct source/receiver keys and stores in one process establish a scoped
exchange test, not independently operated production custody.

**Why:** The governed round-trip mission joins mechanisms with different
evidence requirements. Re-decoding a lossless binary artifact and authenticating
its acknowledgement cannot supply missing telemetry history, codebook tags,
human authority, native admission or physical-target evidence.

**How to apply:** Use an explicit bounded acceptance profile. Require a trusted
historical authority/admission/result lookup and authenticated receiver-retained
readback before closing that profile; preserve all wider qualification gaps.
Never fill them by manufacturing telemetry or treating disposable test enrollment
as production identity.

**Why:** Credential rotation must not invalidate historical evidence, and a crash after Hub acceptance but before local state persistence must not permanently strand a node. Exact idempotent replay closes that gap without allowing altered reuse. Automatic replacement of a partially provisioned key would also break the node's identity continuity. Available local signing material can exist without a receiver credential record or an authorized owner binding.

**How to apply:** Preserve credential history, serialize and persist each stream independently, retain an accepted-but-uncommitted signed payload for exact retry, reject future-dated events, and keep every CMMC mapping suggested, non-certifying, and independently reviewed. Verify existing Mac key bundles on reinstall without rotating or treating local key creation as Hub acceptance. Establish running-signer use through fresh verified signed evidence, and verify each receiver's enrollment and immutable owner independently.

## Native endpoint namespace compatibility

A 401 on an old native endpoint does not by itself establish a bad signing key,
missing enrollment, or a failed canonical signature.

**Why:** A production investigation found legacy NeurPac heartbeat requests
falling through to the browser-session wall while the canonical Nucleus signed
handler was reachable. The rejection occurred before native verification.

**How to apply:** Confirm which handler answers before rotating or re-enrolling
a publisher. Preserve its existing endpoint origin and identity. The operator
approved exact legacy heartbeat/receipt POST compatibility through the same
canonical signed handlers; never bypass enrollment/signature checks or
publicize administrative enrollment, rotation, or evidence-read routes.
Retired names in protocol compatibility identifiers are not permission to
restore retired branding in user-facing product copy.

## Same-input outage acceptance

Classify recovery by the exact failure phase and recovered artifact. Reading
retained receipts after an already completed transfer does not demonstrate
recovery of an interrupted compressed transmission.

**Why:** Physical acceptance requires the original input and its original
governance bindings; substituting another capture or a different failure phase
would change the claim being tested.

**How to apply:** Agree the fault phase and original-byte custody before inducing
an outage. Keep receipt reconciliation distinct from same-input retransmission.
If the selected runtime cannot preserve the required bytes and immutable claims,
stop for a separately reviewed recovery design rather than relaxing acceptance.
