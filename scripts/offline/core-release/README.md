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

## Packaging paths

The coordinated customer entry is **Jacob**, using the existing Hub shell, not
one new Mac app per web product. Follow the same canonical operations manual's
**QS-08** for the unified workflow and release checklist. Existing standalone
native Jacob and Pi installations remain separate until explicitly migrated.
The source inventory/compatibility contract is checked with
`pnpm check:jacob-release`; its successful result is expressly not release
acceptance. Source tests: `pnpm test:jacob-release` and the nested-code fixtures
in `tests/test_jacob_nested_code.py`.

[PACKAGING.md](PACKAGING.md) defines the pinned-input builders:
`build_mac_hub_pkg.py` and `build_pi_fleet_kit.py`. They produce candidates only,
preserve existing identities, and never install, sign, notarize or publish.
The Mac path requires a real pre-signed owner app and a reviewed built full-Hub
runtime. The Pi kit is source-only and requires pre-provisioned native ARM64
Node/system dependencies. Neither path supplies or asserts hardware acceptance.

The missing signed-app prerequisite has a separate, explicit **app-only** mode
in the maintained `build-macos-app.sh` entrypoint. Follow **WI-SIGN-04** in the
operations manual and [APP_ONLY.md](APP_ONLY.md) for reviewed inputs, retained
byte verification and pre-provisioned tools. It does not run the legacy DMG
flow, install dependencies, submit notarization or publish. Preparation/source
tests are not evidence that a native signed app or signed PKG exists.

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

Regenerate the branded GP-OPS-001 PDF and its matching Excel installation
bookmarks together with `python3 -B scripts/offline/export-operator-manual-companion.py`
using local Chromium and Python packages PyMuPDF and XlsxWriter. For the PDF
alone, use `python3 -B scripts/offline/export-operator-manual-pdf.py` (XlsxWriter
not required). The exports assemble the maintained manual including the
standalone Windows/Linux LSOA instruction and write only under
`generated-artifacts/guardian-posse-operator-manual/`. The workbook's section
titles, printed page numbers and PDF checksum come from that render; regenerate
both files before distributing a new edition. These commands do not execute
any installation or signing command shown in the manual.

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