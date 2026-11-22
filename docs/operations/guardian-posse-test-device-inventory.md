# Guardian Posse test-device inventory

Confidential — under NDA. Inventory intake, not device acceptance or testing authority.

## Operator-reported inventory — 2026-11-22

| Asset alias | Role | Hardware identifier | Operating system | Architecture | Memory | Evidence basis |
| --- | --- | --- | --- | --- | --- | --- |
| MAC-HUB | Existing Mac Hub | Mac17,6 | macOS 27.2.1, build 26B131 | arm64 | 48 GB | Operator supplied command output for model, OS and architecture; separately stated memory |
| PI-1 | Existing Sovereign Pi 1 | Raspberry Pi 5 Model B Rev 1.1 | Debian GNU/Linux 13 (trixie); kernel `6.18.34+rpt-rpi-2712` | aarch64 | `MemTotal: 16603504 kB` (approximately 15.83 GiB OS-visible RAM) | Operator supplied device-tree model, OS release, uname and /proc/meminfo output, identified as Pi1; previously registered through Add a Pi, per operator |
| PI-2 | Existing Pen Testing Pi 2 | Raspberry Pi 5 Model B Rev 1.1 | Debian GNU/Linux 13 (trixie); kernel `6.18.34+rpt-rpi-2712` | aarch64 | `MemTotal: 16603504 kB` (approximately 15.83 GiB OS-visible RAM) | Operator supplied device-tree model, OS release, uname and /proc/meminfo output, identified as Pi2; previously registered through Add a Pi, per operator |

Preserve the reported OS version and build exactly. Their pairing has not been
independently verified. Do not infer a marketed Mac model, chip variant, security
configuration, installed release or support qualification from the identifier.
Hostnames, usernames, serial numbers and credentials are intentionally omitted.

## Remaining acceptance evidence

- Installed Hub and agent release/build identifiers.
- Current retained Pi bindings, roles and last-seen state in the Hub.
- Services actually installed and operating on each device.
- Evidence of the approved workflows, alert delivery, identity continuity,
  recovery and rollback, separately from inventory or heartbeat presence.
- Approved device-specific scope and recovery arrangements before active tests.

The operator is connecting Pi power and monitors to collect local inventory.
That is not permission to re-enroll, flash, update or change either installation.
Use existing local access; do not substitute cloud registration for the retained
Hub enrollment.

## White-label distinction

The cloud pilot's synthetic sender and disposable database are test fixtures.
They do not establish that these physical Pis are enrolled in the pilot or
qualified for customer delivery. Keep the live pilot qualification record in
`white-label-staging-handoff.md` separate from physical device acceptance.
