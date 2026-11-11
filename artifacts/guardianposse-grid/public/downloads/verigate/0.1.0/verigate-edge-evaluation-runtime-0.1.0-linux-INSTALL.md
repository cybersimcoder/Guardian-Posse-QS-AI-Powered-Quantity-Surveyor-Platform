# VeriGate Edge Evaluation Runtime 0.1.0 — Linux x86_64/aarch64 kit

## Trust boundary (required)

The archive has an external detached Ed25519 signature. The release authority
is dedicated to VeriGate and is distinct from the GP_RTOS release authority.
The private signing key is never included in this kit. Obtain the public key
and its SHA-256 key ID through an independently pinned release notice or trust
registry. A key downloaded beside this archive is not independent proof of
publisher identity.

The bundled `bin/verigate-edge` refuses to run until the installer has
validated that detached signature with the independently pinned key.

## Host requirements

- Linux x86_64 or aarch64
- Node.js 20 or newer, Bash, tar, sha256sum, and OpenSSL
- No network, database, API, decoder, or operating-system package installation
  is required

## Verify the installer before executing it

Do not execute the downloaded installer until its detached Ed25519 signature has
been verified with the independently pinned publisher key:

```bash
sha256sum -c verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sha256
openssl pkeyutl -verify -pubin \
  -inkey /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \
  -rawin -in verigate-edge-evaluation-runtime-0.1.0-linux-install.sh \
  -sigfile verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sig
```

An installer checksum obtained beside the installer detects transfer errors; it
does not authenticate the publisher. Publisher authentication depends on the
detached signature and independently pinned key.

## Verify, install, and accept

Run these commands from the directory containing the kit and its sidecars:

```bash
sha256sum -c verigate-edge-evaluation-runtime-0.1.0-linux.kit.sha256
bash verigate-edge-evaluation-runtime-0.1.0-linux-install.sh \
  --archive verigate-edge-evaluation-runtime-0.1.0-linux.kit \
  --signature verigate-edge-evaluation-runtime-0.1.0-linux.kit.sig \
  --trust-key /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \
  --expected-key-id $(cat verigate-edge-evaluation-runtime-0.1.0-linux.kit.key-id) \
  --version 0.1.0 \
  --dry-run

bash verigate-edge-evaluation-runtime-0.1.0-linux-install.sh \
  --archive verigate-edge-evaluation-runtime-0.1.0-linux.kit \
  --signature verigate-edge-evaluation-runtime-0.1.0-linux.kit.sig \
  --trust-key /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \
  --expected-key-id $(cat verigate-edge-evaluation-runtime-0.1.0-linux.kit.key-id) \
  --version 0.1.0 \
  --root "$HOME/.local/verigate-edge" \
  --acknowledge-limitations
$HOME/.local/verigate-edge/current/bin/verigate-edge clean
```

Dry-run verifies the archive SHA-256, detached signature, exact release
manifest, SPDX 2.3 SBOM, and acceptance scenarios without activating a
release. Activation requires the explicit limitations acknowledgement.

## Deterministic acceptance scenarios

```bash
$HOME/.local/verigate-edge/current/acceptance.sh
```

Acceptance requires clean = VERIFIED, drifted = CAVEATED, corrupted =
REJECTED, and injected = REJECTED. Replaying the same envelope must reproduce
the same verdict, confidence, and inputHash. Receipt latency and issued-at
timestamps are intentionally not determinism claims.

## Scope exclusions

See [LIMITATIONS.md](LIMITATIONS.md). This kit has no media sealing, production
API/authentication service, real decoder, fitted calibration, latency guarantee,
certification, or compliance claim.
