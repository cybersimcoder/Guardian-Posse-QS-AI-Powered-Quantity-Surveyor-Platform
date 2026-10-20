# Pi2 scoped MacBook capture

The operator approved a bounded capture of Pi2-to-MacBook traffic, repeating the
previous TCP connection test, installing missing capture dependencies, and turning
on the three existing GP Pi services. This supersedes the earlier boot pause for
this operation. It does not approve LAN-wide capture, exploitation, credential
attempts, remote enforcement or an unattended continuous capture daemon.

## Native handoff

Maintained implementation: `scripts/pi-telemetry/pi2-macbook-pcap.py`, with the
existing `pi2-target-connect-check.py` module. Build with
`python3 scripts/pi-telemetry/build-pi2-macbook-capture.py --target <authorized-ip>`.
The output is `generated-artifacts/pi2-macbook-capture-console.sh`. Copy the whole
block into the approved Pi2 console. Do not run this against the workspace's LAN.

The native handoff installs these exact reusable Python sources in a content-bound
directory under `/opt/gp-pi2-capture/`. Existing different programs are
never overwritten. Python uses only its standard library; no pip packages or
virtual environment are needed. If missing, native apt installs only `tcpdump`
and/or `iproute2`, with libpcap supplied by tcpdump's package dependencies. Versions
are read back. No OS upgrade, arbitrary download, key rotation or reinstall occurs.
The full Pi installer also includes these dependencies.

Existing `pi-fleet-agent.service`, `gp-pi2-agent.service` and
`gp-pentest-pi.service` are enabled and started only if stopped. Active senders are
not restarted. The pentest agent's source and entrypoint must match the previously
reviewed readiness-only candidate; a mismatch is reported without replacing it.
Service failure does not prevent the separately authorized bounded capture;
the final report explicitly shows which services are actually on.

The existing pentest agent remains readiness-only. This utility is not its
governed command controller. Optional SpiderClaw/watcher/HAK5 paths, their secrets,
campaign configuration and cloud transfers are not silently activated. “Services
on” is operational state, not identity, governance or enforcement qualification.

## Capture scope and retention

- Interface and local IPv4 address come from the actual route to the named target.
- Filter: TCP between that local Pi address and the named MacBook address only.
- Non-promiscuous; no monitor-mode or network configuration change.
- Up to 60 seconds, 2,000 packets, 256 bytes per packet, at most 544,024 PCAP bytes.
- A separate systemd transient capture service has its own enforced runtime limit,
  control-group cleanup and SIGINT stop for tcpdump flushing.
- The TCP connect test runs during capture. It is an active discovery test, not
  passive-only observation, and may appear in endpoint logs.
- A packet cap can end capture early. Snaplen truncation is reported; this is not
  full-payload session reconstruction. The retained prefix may still contain
  secrets or personal data.

Evidence is private and local under `/var/lib/gp-pi2-captures/macbook-*`:
root-owned directory 0700, `packets.pcap` and `report.json` 0600. No automatic
upload, watcher ingestion, deletion, rotation or overwrite occurs.

Only after capture stop is confirmed does the utility hash and parse the PCAP.
The summary includes packet counts and TCP endpoint/flag aggregates, never raw
payload, headers, credentials or application banners. Large flow lists are
explicitly limited in the terminal report; the PCAP is retained locally.
Unsupported/malformed/truncated PCAPs remain retained and are not reported valid.
Empty captures and service failures are explicit, not successful network maps.

Return the terminal JSON first, not the raw PCAP. A checksum is not a signature;
manual capture metadata is not an owner-bound fleet receipt or hardware
attestation. A direct Wi-Fi/Ethernet Pi cannot observe unrelated switched unicast
traffic; a wider consulting map needs separately scoped targets and an appropriate
authorized router/mirror/TAP/endpoint vantage.

Tests use isolated packet fixtures and mocked apt/systemd; they never scan or
capture from the workspace. Native lifecycle, dependency and PCAP acceptance
remain pending the operator's actual run.

If capture succeeds but service activation is incomplete, do not rerun or replace
the capture. Build a services-only console with
`build-pi2-macbook-capture.py --services-only`, producing
`generated-artifacts/pi2-services-on-console.sh`. It retries only the already
authorized GP service activation. It never starts a capture, installs packages,
changes enrollment or modifies retained packet evidence. Failures include a fixed
`failedCheck` stage plus safe source-file metadata, hash and entrypoint-match
booleans; raw arguments, environment files and arbitrary exception text stay
private. Do not bypass a failed source or entrypoint check.

For the specifically observed UID-1000, mode-0664 source ownership mismatch,
`--services-only --repair-pentest-permissions` builds
`generated-artifacts/pi2-services-repair-console.sh`. This explicitly requests a
metadata-only repair of the stopped pentest agent: bounded no-follow regular-file
read, exact reviewed hash, single hardlink, stable inode, then root:root ownership
and 0644 mode through the held file descriptor. Bytes and metadata are rechecked
before the ordinary activation gates. It does not replace source, recursively
change directories, read configuration/keys or modify packet evidence. A different
hash or failed readback leaves the service unstarted. This is a field repair,
not signed release qualification or proof of all surrounding filesystem security.
