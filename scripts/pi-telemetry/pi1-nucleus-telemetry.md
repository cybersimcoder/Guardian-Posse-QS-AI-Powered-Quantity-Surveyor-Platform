# Pi 1-owned Nucleus telemetry and local Hub accounts

## Scope

This source adds NC2 encoding to the existing Sovereign Pi 1 fleet agent.
It does not install or activate a release on equipment, relocate the existing
Mac field services, change API destinations, re-enroll Pis, rotate keys, reset
accounts, or establish production readiness.

Every newly emitted self-observation in the sovereign agent's normal send
loop is encoded **on that Linux source agent**, before the existing Ed25519
receipt is signed and durably spooled. It includes minimal local OS metrics;
optional host diagnostics remain subject to their existing opt-in.
Explicit caller-supplied observations and other Pi roles retain their existing
paths. Survey/instrument measurements remain outside the host-telemetry
compression envelope and retain their existing custody requirements.
There is no Mac-payload forwarding path and no browser dependency.

## Wire and restoration

The profile is `nc2-lz77-v2-binary`. The canonical SDK decoder is used at the
Apple Silicon Mac Hub. An incompressible input retains explicit
`raw-passthrough`; base64 and envelope overhead can produce negative net
savings. Nothing guarantees bandwidth savings.

The original signed payload includes the compressed bytes, original length,
encoded digest and original digest. The Hub bounds decoding, verifies exact
restoration by digest, and preserves the **original** signed envelope in the
existing receipt store. It does not replace the evidence preimage with decoded
JSON. Signing-key verification, ownership and chain/replay admission still use
the existing fleet verifier.

The agent advances its journal only when the reply matches this exact
node/sequence/key/receipt and confirms the original/restored digest plus the
native Mac decoder target. Replies remain Hub-reported operational evidence;
private-LAN HTTP does not authenticate the Hub. Use an approved authenticated
transport for stronger receiver assurance. Neither field labels nor a node
signature establish hardware attestation or separate VeriGate acceptance.

Old uncompressed queued receipts replay unchanged. Older receivers cannot
confirm the new restoration contract; the agent retains the queued bytes and
reports failure instead of silently switching to Mac encoding or another
destination. Coordinate both source updates under the existing native change
authorization. Do not install only the new agent against an unqualified old Hub.

The local Hub fleet view shows retained NC2 observations separately from
receipt freshness. Decoding there is recomputed from retained signed evidence,
not an assertion that a historical receipt is currently reporting.

## Human accounts

Installation-operator access remains distinct from a human account. On the
Hub computer, local account controls expose existing-account sign-in,
invitation acceptance, and own-password changes. First-administrator creation
appears only after a live setup-status check confirms an empty account store.
Unknown status keeps creation disabled. Server-side first-account creation
is transaction-serialized and refuses setup once any account exists.

Existing roles are read back from the server. Installation access cannot
acquire an administrator password or role. Local accounts are not migrated
from hosted sign-in, and matching email addresses do not join those identities.
The installed Mac login failure still requires observation on the actual
installed bytes; source tests do not prove it is resolved there.

## Qualification before activation

Preserve the working source/state and tested recovery path. Under a separately
approved coordinated transition, verify:

- The intended existing Pi 1 identity, owner, active signing key and chain
  continue without re-enrollment or rotation.
- Fresh Pi-signed source observations report the actual Linux/ARM64 source.
- The native Apple Silicon Mac retains and verifies the same signed receipt,
  and recomputes matching original/restored hashes.
- The Pi journal records the matching Hub-reported restoration; restart and
  network-loss tests preserve exact queued bytes and chain continuity.
- Measured envelope bytes and net savings are recorded, including negative
  savings where present.
- The actual existing human super-administrator can sign in, change their own
  password when authorized, reload, and retain the server-verified role.
- Separate approval and receiver-admission evidence stays separately scoped.

Synthetic source tests are not physical Pi/Mac acceptance evidence.
