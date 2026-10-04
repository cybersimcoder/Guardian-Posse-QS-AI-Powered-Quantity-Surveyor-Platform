# Boot discovery and approval-only changes

## Approved behavior

The operator selected **approval for every corrective change**. Installed boot
startup, existing service supervision, discovery announcements and authenticated
telemetry may run automatically. A new governor-issued corrective action must
have explicit approval for its exact device, operation and parameters.

Announcements never enroll an unknown device, grant command authority or prove
that cybersecurity is effective. No change to existing Pi identities, static
Ethernet, Wi-Fi, credentials, models or historical receipts is authorized merely
because the device becomes discoverable.

## Source changes prepared

### Pi

The existing fleet-agent installer now requires Avahi and enables it for OS
boot. Missing Avahi, failed activation, invalid roles and unsafe/occupied
discovery files fail explicitly, before fleet-agent replacement or activation.
The approved Avahi package must be supplied through the reviewed target package
process; this installer does not download or silently install dependencies.

The supported roles remain Sovereign Pi and pentesting Pi. Other Pi roles need
their own reviewed profile; they are not silently aliased or enrolled.
`_gp-pi._tcp` advertises the existing port-22 discovery hint, not a new HTTP API.
It contains role/version only, no node identity, keys, ticket or owner metadata.

The outbound orchestrator now validates the command's target, version, safe ID,
sequence, signed Hub approval-reference format, expiry and allowlisted
parameters before creating command paths or invoking an effect. Same-node,
authenticated invalid commands retain rejected outcomes. Expired retained work
may be classified during recovery, but is never authorized to execute.
Configuration must be private and owned by the executor account.

**Scope:** A local reference-format check is not independent proof of a human
approval. The authenticated Hub approval/queue path, HMAC verification and live
acceptance remain required. The existing allowlisted service-restart operation
can change a service; no arbitrary shell, firewall-disable or quarantine
operation was added. Broader security adapters remain unsupported until built,
approved and independently qualified.

### Mac mini

`scripts/offline/configure-mac-mini-boot.py` is a separate, read-only-by-default
next-boot migration utility. It supports the existing enrolled
`com.guardianposse.edge-heartbeat` and `homebrew.mxcl.nginx` user services.
It adds `_gp-edge._tcp` discovery on the explicitly reviewed Edge listener port.

A review produces a digest of the target, source configuration, heartbeat
script, port and proposed jobs. Apply requires root and explicit approval of
that exact digest. The utility:

- copies supported existing jobs into the system launchd domain, retaining the
  non-root account and original program arguments;
- enables future OS-boot startup and suppresses future GUI duplicates;
- leaves original LaunchAgent files and currently running processes alone;
- never calls bootout, bootstrap, kickstart, load or unload;
- rejects foreign/occupied services, source drift, symlinks, credential-bearing
  plist environments and unknown inspection results;
- serializes changes, publishes complete plist bytes without overwrite and
  retains private recovery records;
- restores prior flags and removes only its unchanged created files on a
  detected apply failure, reporting incomplete recovery honestly.

This is **not** part of the current generated installer yet. Do not execute it
from a stale checkout or an unverified download. The exact source/release,
existing listener port, target account, recovery and maintenance window must
be reviewed before a device-level apply.

The utility reports `CONFIGURED_FOR_NEXT_OS_BOOT`, never READY. macOS OS-stage
startup may still depend on FileVault disk unlock. It does not establish
pre-OS protection, full Hub pre-login governance or Mac mini action enforcement.
The Mac Hub GUI/login startup policy is unchanged.

## Verification and remaining gates

Linux fixtures verify required Pi discovery failures, command approval/identity
denials, mocked execution after Hub acceptance, Mac boot configuration,
non-root ownership, unchanged original jobs, drift/collision rejection,
concurrent-apply rejection and verified recovery.

Fixtures do not prove native execution. Actual cold boot, authenticated
end-to-end operation, effective protection, signed release bytes and hardware
acceptance are pending. No physical device or published deployment was changed.
The existing private review source pin was not advanced.

Production readiness remains **NOT_READY**. Remaining work includes generated
installer integration, truthful runtime status/approval UI coverage, full
device-bound human-approval verification, broader corrective security adapters,
Mac Hub power-on coverage and target-host acceptance before rollout.