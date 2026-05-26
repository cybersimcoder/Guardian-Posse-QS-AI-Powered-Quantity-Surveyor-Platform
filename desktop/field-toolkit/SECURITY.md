# Kojie Field Toolkit — Security & IT Brief

This document is shipped inside the installer (`%ProgramFiles%\Kojie Field
Toolkit\resources\SECURITY.md`) so IT can read it post-install on an
air-gapped machine.

## Network behaviour

| Question                                                | Answer |
| ------------------------------------------------------- | ------ |
| Does the app open outbound sockets?                     | **No.** |
| Does the app contact any remote server at startup?      | **No.** |
| Does it auto-update?                                    | **No.** |
| Does it send telemetry, crash reports, or analytics?    | **No.** |
| Does it use a license server / phone-home activation?   | **No.** The installer itself is the entitlement. |
| Does it bind any network port?                          | **Loopback only** (`127.0.0.1`, OS-assigned ephemeral port). |

Verifiable with Wireshark on the host or with a host-based firewall set
to default-deny outbound for the process.

## Process model

* Electron 33.x with `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`, `webviewTag: false`.
* Content Security Policy: `default-src 'self'; style-src 'self'
  'unsafe-inline'; img-src 'self' data:;` — no remote sources, no
  `unsafe-eval`.
* `webRequest.onBeforeRequest` cancels any non-loopback URL.
* `will-navigate` and `setWindowOpenHandler` block navigation outside
  the internal origin.
* `shell.openExternal` is overridden to a no-op so no calculator can
  open a browser to a remote URL.

## Data at rest

* All calculator inputs and outputs stay in the user's session
  (`localStorage`/`sessionStorage`) and on the local filesystem when
  the user explicitly clicks "Export". Nothing is written to the
  network and nothing is written outside the user profile.

## Installation footprint

* NSIS installer writes to `%ProgramFiles%\Kojie Field Toolkit\` by
  default (changeable at install time) and creates Start Menu /
  Desktop shortcuts.
* Portable build writes nothing to the registry; runs from any
  writeable location, including USB drives.
* Uninstaller (`Add/Remove Programs` → "Kojie Field Toolkit") removes
  every file it installed; user-saved exports outside the install
  directory are left in place.

## Code signing

Release builds are Authenticode-signed with an EV code-signing
certificate issued to Kojie.works. The SHA-256 of each release binary
is published on the Downloads page and is reproducible from the
signed installer (`certutil -hashfile <path> SHA256`).

## Reporting vulnerabilities

Email `security@kojie.works`. We respond within two business days.
