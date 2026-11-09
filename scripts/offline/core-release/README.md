# First core offline release verifier

This is a deliberately narrow release gate for exactly two artifacts:

* `mac-hub-arm64.pkg`: the Apple Silicon **Mac Hub package**, not the older
  Guardian Posse Offline Edition DMG.
* `pi-fleet-agent-linux-arm64.tar.gz`: the ARM64 Linux fleet-agent kit, for
  both `sovereign` and `pentest` roles.

The filenames and role/architecture values are release contract, not guesses
about whether another existing installer output is equivalent. Until an
actual Mac Hub `.pkg` and Pi kit are produced and reviewed, there is no
release media to sign.

## Signing and verification

Start with **WI-SIGN-01** in the
[operations manual](../../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sign-01--observe-the-existing-macbook-signing-prerequisites).
`node scripts/offline/core-release/mac-signing-preflight.mjs` observes the existing
MacBook signing prerequisites only. It never signs, exports keys, changes trust,
looks up passwords or submits notarization. Even exit 0 leaves release readiness
false. Use a separately reviewed source copy; do not assume a working older Hub
already contains the new utility.

Use an independently controlled Ed25519 private key. Never put that private
key or the trusted public key in the release-media directory. The verifier
requires a public key and a separately pinned SPKI-DER SHA-256 fingerprint:

```sh
node scripts/offline/core-release/sign-manifest.mjs \
  --release-dir /secure/staging/core-release \
  --mac-hub /reviewed/path/mac-hub-arm64.pkg \
  --pi-kit /reviewed/path/pi-fleet-agent-linux-arm64.tar.gz \
  --private-key /external/secret/release-ed25519-private.pem

node scripts/offline/core-release/verify-release.mjs \
  --release-dir /mounted/release-media \
  --public-key /independent/trust/registry/release-ed25519-public.pem \
  --fingerprint 'SHA256:<independently-pinned-lowercase-hex>'
```

The verifier deliberately exits nonzero while status is `NOT_RELEASE_READY`,
even if the manifest and payload integrity checks pass. Never use its integrity
result alone as a customer-release approval.

The signer copies the two explicitly supplied files into a fresh release
directory, creates canonical JSON binding each exact filename, byte length,
SHA-256, product role, and architecture, and writes a detached Ed25519
signature over those exact manifest bytes. Refusal to overwrite makes the
signing operation non-destructive. Keep the fingerprint in an independent
trust registry and establish its authenticity out of band. A key supplied
alongside media is not trust.

The verifier rejects invalid signatures/fingerprints, malformed or
non-canonical manifests, wrong product/roles/architectures, traversal,
symlinks, missing/extra entries, and payload byte/size changes. On macOS it
also requires package signature validation, a valid stapled notarization
ticket, Gatekeeper install assessment, an expanded package containing
exactly one app, strict code-signature verification, Gatekeeper execution
assessment, and an arm64-only app executable. It expands into a temporary
directory for inspection and performs no installation.

## Honest status and blockers

Integrity verification is not release acceptance. This verifier currently
reports `NOT_RELEASE_READY` even when media integrity verifies. On non-macOS
systems Apple Developer ID signature, notarization/staple, Gatekeeper, and
actual app architecture checks cannot be performed. Full first-release
acceptance additionally requires documented physical acceptance of the Pi
fleet-agent kit on ARM64 hardware for both sovereign and pentest roles. No
such hardware acceptance evidence is included or synthesized here.

Explicit blockers: real Mac Hub `.pkg`; real ARM64 Pi fleet-agent kit;
external release signing key and independently pinned public-key fingerprint;
macOS signature/notarization/staple/Gatekeeper validation; and physical Pi
fleet acceptance evidence. No signatures, payloads, or acceptance evidence
are fabricated. Docker images are optional future scope and are not included
in this first core release contract. The legacy Offline Edition DMG is not
treated as a Mac Hub package. Nothing here installs software or publishes a
release.

## Pure tests

`node --test scripts/offline/core-release/tests/core-release.test.mjs`

Tests create short-lived Ed25519 keys and arbitrary fixture bytes only in
temporary directories; they do not create release media or real signatures
for distribution.