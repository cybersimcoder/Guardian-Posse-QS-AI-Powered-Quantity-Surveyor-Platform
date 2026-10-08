# Sovereign Pi 1 — GP_RTOS proof-package installation

## Status and scope

Target selected by the operator: **Sovereign Pi 1**.

**OPERATOR-REPORTED INSTALLED AND VERIFIED: POSIX_PROOF_READY (2026-10-07).**
The operator supplied a successful installed-verifier receipt for version
`1.0.0` at `/opt/gp-rtos-proof`, with Ed25519 archive-signature verification,
the documented publisher key ID, and `limitationsAcknowledged:true`.
`targetRtosReady:false` and `certification:false` remain explicit.
This is operator-provided terminal evidence, not a direct workspace inspection,
a signed node-identity attestation, or production/native-appliance acceptance.

Earlier workspace TCP connections to the retained Pi and Mac Hub addresses
timed out. That was an access limitation, not evidence that the devices were
down. The installation was performed through the operator's Pi terminal.

The first-install instructions below must not be repeated against an occupied
root. Preserve the installed release and receipts; use verification-only checks
for an existing installation.

Run the following only in a verified local Pi 1 terminal or an existing,
authenticated SSH session from the management LAN. Do not open router ports,
disable protection, guess an SSH account or provide passwords/private keys in
chat. Confirm the terminal belongs to the independently enrolled Sovereign Pi 1,
not HaK5 Pi 2, using the existing inventory and identity/receipt checks.

This installs the **Linux POSIX proof package**, not a replacement OS. It does
not flash firmware, enroll/rekey a node, alter networking, add a persistent
defense service, install SpiderClaw, or activate production cybersecurity.
It builds/runs a five-payload simulator harness and retains local receipts.
Live Hub governance integration and native appliance acceptance remain
separate gates.

## 1. Pi 1 terminal — prerequisite inspection

```bash
uname -s
uname -m
hostname
for tool in bash gcc make node sha256sum tar openssl curl flock; do
  command -v "$tool" || printf 'MISSING: %s\n' "$tool"
done
if test -e /opt/gp-rtos-proof || test -L /opt/gp-rtos-proof; then
  printf '%s\n' 'Existing GP_RTOS root: stop and review before any update.'
else
  printf '%s\n' 'No existing GP_RTOS root found.'
fi
```

Proceed only on the verified Pi 1, with Linux **aarch64**, all prerequisites
present and the installation root unoccupied. Missing tools require a separate
reviewed prerequisite-installation action; these instructions do not install
them automatically. Confirm the working Hub has passed its required acceptance
before adding this package.

## 2. Pi 1 terminal — download checked media

The following only creates a new user-owned preparation directory and downloads
media. It does not run the downloaded installer or change `/opt`.

```bash
GP_RTOS_WORK="$(mktemp -d "$HOME/gp-rtos-pi1.XXXXXX")"
export GP_RTOS_WORK
(
  set -eu
  cd "$GP_RTOS_WORK"
  curl --fail --silent --show-error --proto '=https' --tlsv1.2 \
    --max-time 120 \
    --output gp-rtos-posix-proof-install-kit-1.0.0.kit \
    'https://kojieai.com/guardianposse-grid/downloads/gp-rtos/gp-rtos-posix-proof-install-kit-1.0.0.kit'
  printf '%s\n' \
    '7b1a36948a86e187fb1139949293ca8feacb626280376e216b13671ca54f04ee  gp-rtos-posix-proof-install-kit-1.0.0.kit' \
    | sha256sum -c -
  tar --no-same-owner --no-same-permissions -xzf \
    gp-rtos-posix-proof-install-kit-1.0.0.kit
  cd gp-rtos-posix-proof-install-kit-1.0.0
  printf '%s\n' \
    '816d35227f57b06ce40a8808b96bddb241611a34d24996ed40b6fbeee1cefed0  install-gp-rtos-proof-package.sh' \
    'e80b8e338e90af7df48662820d7438f590cb871508417874520056ebe4550281  gp-rtos-pcm-premium-1.0.0-linux.tar.gz' \
    | sha256sum -c -
)
printf 'Preparation directory: %s\n' "$GP_RTOS_WORK"
```

The URL was obtained from current deployment metadata plus the checked
artifact route. Downloaded published bytes matched the pinned kit hash.
Checksums alone do not independently authenticate the publisher.

## 3. Pi 1 terminal — independently trusted public key and dry run

Obtain the dedicated **public** release-signing key through an independently
approved authority channel. Do not treat a convenience key download from the
same media site as independent trust. Never supply a private key.

The observed signing-key DER SHA-256 is:

`2b5207a036f14beed7746f0c2e6bbbafd07d61c3fb9b13136c3115863e3286fe`

Have the authority independently confirm this exact ID before using it. If
that confirmation is unavailable, **stop here**.

```bash
IFS= read -r -p 'Absolute path to the independently approved PUBLIC key: ' GP_RTOS_TRUST_KEY
export GP_RTOS_TRUST_KEY
(
  set -eu
  case "$GP_RTOS_TRUST_KEY" in /*) ;; *) echo 'Absolute public-key path required'; exit 1;; esac
  cd "$GP_RTOS_WORK/gp-rtos-posix-proof-install-kit-1.0.0"
  GP_RTOS_KEY_ID="$(openssl pkey -pubin -in "$GP_RTOS_TRUST_KEY" \
    -outform DER | sha256sum | awk '{print $1}')"
  test "$GP_RTOS_KEY_ID" = \
    '2b5207a036f14beed7746f0c2e6bbbafd07d61c3fb9b13136c3115863e3286fe'
  bash ./install-gp-rtos-proof-package.sh \
    --archive "$PWD/gp-rtos-pcm-premium-1.0.0-linux.tar.gz" \
    --sha256 e80b8e338e90af7df48662820d7438f590cb871508417874520056ebe4550281 \
    --signature "$PWD/gp-rtos-pcm-premium-1.0.0-linux.tar.gz.sig" \
    --trust-key "$GP_RTOS_TRUST_KEY" \
    --expected-key-id "$GP_RTOS_KEY_ID" \
    --root /opt/gp-rtos-proof --version 1.0.0 --dry-run
)
```

Use the same terminal so the preparation variables remain available. Any
failed command means stop, not continue to installation. A successful dry run
is still **NOT_READY** and does not approve execution.

## 4. Explicitly approved Pi 1 installation only

Do not run this section until the exact Pi identity, Hub acceptance, public-key
authority, dry-run plan and maintenance/recovery conditions have been reviewed.
The operator must approve this exact device/action, release hash and
installation root, accepting the POSIX/native-target/WCET/certification limits.

```bash
(
  set -eu
  test "$(uname -s)" = Linux
  test "$(uname -m)" = aarch64
  test ! -e /opt/gp-rtos-proof
  test ! -L /opt/gp-rtos-proof
  cd "$GP_RTOS_WORK/gp-rtos-posix-proof-install-kit-1.0.0"
  printf '%s\n' \
    'Approve only on independently verified Sovereign Pi 1 after the reviewed dry run.'
  IFS= read -r -p 'Type INSTALL-GP_RTOS-PI1 to approve this exact installation: ' approval
  test "$approval" = INSTALL-GP_RTOS-PI1
  sudo bash ./install-gp-rtos-proof-package.sh \
    --archive "$PWD/gp-rtos-pcm-premium-1.0.0-linux.tar.gz" \
    --sha256 e80b8e338e90af7df48662820d7438f590cb871508417874520056ebe4550281 \
    --signature "$PWD/gp-rtos-pcm-premium-1.0.0-linux.tar.gz.sig" \
    --trust-key "$GP_RTOS_TRUST_KEY" \
    --expected-key-id 2b5207a036f14beed7746f0c2e6bbbafd07d61c3fb9b13136c3115863e3286fe \
    --root /opt/gp-rtos-proof --version 1.0.0 --acknowledge-limitations
  sudo bash ./install-gp-rtos-proof-package.sh \
    --root /opt/gp-rtos-proof --verify-install
)
```

The confirmation above is an explicit local operator action, not a substitute
for independently verified device identity or a central signed approval record.
Do not represent it as such.

## 5. Receipts and recovery

On actual success, retain:

- `/opt/gp-rtos-proof/current/readiness-receipt.json`
- `/opt/gp-rtos-proof/current/native/gp-rtos-harness/build/gp-rtos-run.json`
- installation/verification output and the independently verified authority ID.

Expected bounded result: **POSIX_PROOF_READY**, `targetRtosReady:false`,
`certification:false`, exactly five passing round-trip payload receipts. This
does not prove that a native RTOS or production defense service is running.
On 2026-10-07, the operator supplied an installed-verifier result with
`status:"passed"`, `readiness:"POSIX_PROOF_READY"` and detail
`"installed POSIX proof verified"`. Its `archive` and `archiveSha256` fields
were null because this was verification-only output; retain the separate
installation receipt and harness receipt listed above for the installation
record. Their actual target-side file contents were not retrieved by the
workspace.

If installation fails, stop and retain the output and residual root for review;
do not delete it or overwrite credentials. There is no prior GP_RTOS release
to roll back on a first installation. After separate approval, deactivation is:

```bash
sudo bash "$GP_RTOS_WORK/gp-rtos-posix-proof-install-kit-1.0.0/install-gp-rtos-proof-package.sh" \
  --root /opt/gp-rtos-proof --uninstall
```

Deactivation retains immutable release files and receipts. Do not use rollback
unless a previously accepted GP_RTOS release actually exists.