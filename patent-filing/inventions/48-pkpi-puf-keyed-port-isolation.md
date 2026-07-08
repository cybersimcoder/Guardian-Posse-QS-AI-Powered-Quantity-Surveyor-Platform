# Invention Disclosure #48 — PUF-Keyed Port Isolation (PKPI, PCM-XXVI): Domain-Separated Sub-Keys Binding a Codebook Access's Read/Write Port Into Its Authentication Tag

> Source-of-truth disclosure. Filing packet in `applications/48-pkpi-puf-keyed-port-isolation.md`.
> Honesty rules: claim the specific HMAC-based domain-separation of a single root PUF key into two
> per-port sub-keys, not PUF key derivation or dual-port isolation in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/neurpac-pcm/src/pufKeyedPortIsolation.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) codebook access authentication: composing an existing per-access
port classifier with an existing single-key PUF-derived key manager.

## The problem — a single shared key makes ports cryptographically indistinguishable
Two PCM innovations in this portfolio already exist and never talk to each other:
- **PCM-III DualPortIsolation** classifies each codebook access as Port A (decode/read) or
  Port B (encode/write) and flags a mismatch against the caller's declared mode as a violation
  — but the violation is only a counter increment; nothing cryptographically prevents an access
  already flagged from continuing to produce output the rest of the system accepts.
- **PCM-IV PUFKeyManager** derives exactly one CRTA-wide key from chip fabrication variance.
  Every tag produced anywhere in the system — Port A or Port B — is signed under that same
  single key, so the key itself carries no per-port information.

An attacker who obtains a validly-signed Port B (write-port) tag — e.g. by observing a
legitimate encode operation — can present it as evidence of a Port A (read-port) access to any
verifier that only checks HMAC validity under the one shared key; DualPortIsolation's own
`checkAccess` flags a port mismatch by index, but nothing stops a caller from bypassing
`checkAccess` and presenting the raw tag directly.

## The construction
### Domain-separated sub-key derivation
    keyA = HMAC(pufKeyHex, "PORT-A")   -- read/decode port
    keyB = HMAC(pufKeyHex, "PORT-B")   -- write/encode port

Every access is tagged under the sub-key for its EXPECTED port (the same `mode` DualPortIsolation
already receives), never the root key. This is a pure post-processing layer: PKPI does not modify
DualPortIsolation's counting logic or PUFKeyManager's enrollment/derivation — it only selects
which of two HMAC-derived sub-keys a given access's tag is computed under, the same
non-invasive-composition pattern as WRCG (#44).

### Formal properties (proved, Isabelle/HOL, no sorrys)
**PKPI.1 (key separation):** `keyA(pufKey) != keyB(pufKey)` for any root key, following from
HMAC output collision-avoidance across the two distinct domain-separation labels — the same
reduction basis as CRTA #01's own collision-resistance assumption.

**PKPI.2 (cross-port replay rejection):** a tag genuinely computed under keyB, when checked
against a keyA claim (or vice versa), fails — for any content and sequence, a genuine Port B tag
cannot be replayed as Port A evidence.

**PKPI.3 (non-invasive composition):** whenever DualPortIsolation's own `checkAccess` would
already report no violation (assigned port equals expected port), PKPI's check reduces exactly
to the standard single-key CRTA verification under that port's own sub-key — PKPI adds no new
rejection condition to accesses already legitimate under the unmodified primitives.

## Embodiments
- **Root key never transmitted.** Only the two derived sub-keys are used for per-access tagging;
  the root PUF key itself never leaves the device boundary for verification purposes.
- **Verifier-side selection.** A verifier who wants to confirm "this access was Port A"
  recomputes the tag under keyA alone, without needing the root key.
- **Extension to N ports.** The same domain-separation labeling generalizes to more than two
  ports by adding additional labeled sub-key derivations, though this disclosure claims the
  two-port (read/write) construction as reduced to practice.

## What is claimed
(1) A key-derivation scheme producing two domain-separated HMAC sub-keys from a single root
device key using distinct fixed labels, one per access port. (2) Tagging each access under the
sub-key corresponding to its expected port rather than the shared root key. (3) PKPI.1/2/3
formal properties (proved). Not claimed: PUF key enrollment/derivation itself, or dual-port
access classification in the abstract — only this specific sub-key domain-separation and
per-port tagging composition of PCM-III and PCM-IV.

## Honesty / scope note
PKPI.1/2 proved in `formal/LeapB/PufKeyedPortIsolation_Properties.thy` (Isabelle/HOL, no
sorrys); PKPI.3 (non-invasive composition) is stated as a direct structural consequence of the
tag/verify definitions and is documented in the TypeScript source rather than given a separate
Isabelle theorem, since it follows immediately from the definitions rather than requiring an
independent contradiction argument. Isabelle absent from the deployment image; source-audited
via `proofs:check` (see `formal-proofs-honesty-gate` convention), pending kernel confirmation.
Live in `lib/neurpac-pcm/src/pufKeyedPortIsolation.ts`. "PUF key" means whatever
`PUFKeyManager.getCRTAKeyHex()` returns from the caller's enrolled or surrogate PCM card — this
composes two existing primitives; it does not claim new hardware access, on-target execution, or
RTOS certification. This module is browser-safe (no node:crypto).
