# First core offline release verifier

## Draft Mac dependency repair

The maintained dependency preparer now uses a normal frozen workspace install,
not legacy deploy. It retains the complete private workspace for content and
resource review; no portable dependency file map is emitted for the native
assembler. See [the updated dependency procedure](PRODUCTION_DEPENDENCIES.md)
and [retained repair register](FINAL_PR_REPAIR_REGISTER.md).
The native AppKit builder and its separately reviewed resource gates below are
preserved. The Electron/Python path remains separate. Neither path is supplied
with approved dependencies by this preparation result. No historical grant,
public-marker review, source checksum or passing fixture authorizes a new
Mac attempt, signing, notarization or installation.

The native app and core package consumers have a separate exact isolated-store
review lane described in `NATIVE_APP.md` and `PACKAGING.md`. Default and older
linked reviews still refuse store targets. A new full resource review and a
distinct full package review are required; source prototypes and store-copy
receipts do not self-approve. No target runtime, first-install bootstrap,
signing or release acceptance is established by this source integration.

The separate [native app source builder](NATIVE_APP.md) compiles an ARM64
existing-enrolled-Hub launcher and assembles reviewed resources without running
the app, Developer ID signing or changing services. It does not bootstrap a Hub
or establish native acceptance. Continue through the separate app-signing,
package-preparation and final release gates; a compiler success is not READY.

This is a deliberately narrow release gate for exactly two artifacts:

* `mac-hub-arm64.pkg`: the Apple Silicon **Mac Hub package**, not the older
  Guardian Posse Offline Edition DMG.
* `pi-fleet-agent-linux-arm64.tar.gz`: the ARM64 Linux fleet-agent kit, for
  both `sovereign` and `pentest` roles.

The filenames and role/architecture values are release contract, not guesses
about whether another existing installer output is equivalent. Until an
actual Mac Hub `.pkg` and Pi kit are produced and reviewed, there is no
release media to sign.

## Preparing core package inputs

The separate [core packaging procedure](PACKAGING.md) validates a separately
reviewed, already-built native Hub app and ARM64 fleet kit, stages exact bytes
and can create an unsigned Mac package on an explicitly approved ARM64 Mac.
It has no signing, installation, service-activation or publication action.
It does not build the native app or infer runtime dependency completeness from
an inventory. Missing native/runtime inputs remain blocked. The standalone
Legal AI/Talent wrapper is not substituted for the core app package.
All acceptance and independent-signature requirements below remain unchanged.

## Signing and verification

Start with **WI-SIGN-01** in the
[operations manual](../../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sign-01--observe-the-existing-macbook-signing-prerequisites).
`node scripts/offline/core-release/mac-signing-preflight.mjs` observes the existing
MacBook signing prerequisites only. It never signs, exports keys, changes trust,
looks up passwords or submits notarization. Even exit 0 leaves release readiness
false. Use a separately reviewed source copy; do not assume a working older Hub
already contains the new utility.

The separately gated timestamp and read-only notarization-access follow-ons are
documented in **WI-SIGN-02** and **WI-SIGN-03** of the same manual. Both require
explicit operation-specific consent; neither changes release readiness. They
use `mac-signing-follow-on-cli.mjs` and its companion module together. Existing
Apple identities and named Keychain profiles stay on the MacBook. No customer
binary, private key or raw password is accepted.

The operator manual can be regenerated as a downloadable PDF using
`python3 scripts/offline/export-operator-manual-pdf.py` with locally installed
Chromium. This assembles the maintained manual first and writes only under
`generated-artifacts/guardian-posse-operator-manual/`; it does not execute any
installation or signing command shown in the document.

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

The source-only Mac dependency executor is a separate library, not an operator
CLI or native producer. Its exact inputs, distinct execution-instruction scope,
private staging, stopped-output handling and unqualified target boundaries are
documented in **WI-SIGN-40** of the canonical
`docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`.
Source tests include synthetic child processes only; they do not authorize
actual Mac execution or package installation. The fresh offline store is
unseeded by default and never falls back to registry acquisition. An optional,
separately approved, hash-pinned store snapshot copy is documented in the same
WI-SIGN-40. Copying its exact bytes is not cache completeness, native closure or
target qualification; there is no automatic exporter, CLI or network fallback.

`node --test scripts/offline/core-release/tests/core-release.test.mjs`

Tests create short-lived Ed25519 keys and arbitrary fixture bytes only in
temporary directories; they do not create release media or real signatures
for distribution.
## Additional pinned signing and isolated app-only tooling

The native AppKit builder above remains the maintained native launcher path. The additional [app-only preparation](APP_ONLY.md) preserves the previously reviewed retained-build workflow as a separate Electron alternative; it does not replace AppKit or authorize provisioning/execution. [PACKAGING.md](PACKAGING.md) now also documents the separately inventoried Python builders and independently pinned Apple signature policy. Final macOS verification pins the GP Application and Installer leaves/team and requires trusted timestamps, stapled notarization and Gatekeeper checks. Diagnostic/import/probe instructions are WI-SIGN-04 through WI-SIGN-23 in the canonical operator manual. Existing successful disposable signing tests never qualify the real app/PKG.
