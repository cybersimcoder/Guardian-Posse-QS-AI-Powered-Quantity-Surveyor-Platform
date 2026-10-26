# GP Pi2 continuous passive-capture agent

## What changes

This is a substantive native agent upgrade, not a readiness label change.
The main process of the existing `gp-pentest-pi.service` becomes a root-managed
Python supervisor that controls a continuous tcpdump stream. Its existing Node
telemetry/C2 reporter runs as a child under its original UID, GID and supplementary
groups, with its existing environment and separate credentials unchanged.
The old reporter's remote-execution readiness restriction remains in place.
Its remote status does not describe the new local capture controller's authority.

The upgrade restarts **only** the pentest service, once. Fleet and companion
services are observed but neither restarted nor re-enrolled. Existing source
bytes and original service files are not replaced. A managed systemd drop-in
selects the new supervisor, enables watchdog supervision, and kills its process
group on shutdown. Linux parent-death handling additionally kills an orphaned
tcpdump if the supervisor is killed.

The controller is designed to stay enabled across boots. Native restart/reboot,
physical network movement, storage pressure and sustained-load qualification
remain to be witnessed on the selected Pi. Source tests are not that evidence.
No signed customer release or complete active-pentest qualification is claimed.

## Install on the existing Pi2

Build on the source workspace:

```sh
python3 scripts/pi-telemetry/build-pi2-continuous-capture.py
```

Copy the complete `generated-artifacts/pi2-continuous-capture-install-console.sh`
block into Pi2's console. It contains compressed, checksum-bound exact maintained
sources. It is not a signed distribution. The installer is default-NO_ACTION
without `--install`, refuses non-root/non-ARM64 targets, checks the reviewed
legacy source and service entrypoint, validates code/environment-file metadata
without reading credentials, and refuses unknown occupied managed paths.

Missing native dependencies are limited to tcpdump (including its libpcap runtime),
iproute2 and iw. Python is standard-library-only. No pip or distro upgrade.
Managed programs live under `/opt/gp-pi2-continuous/releases/`. The persistent CLI:

```sh
sudo /opt/gp-pi2-continuous/gp-pi2-capture status
sudo /opt/gp-pi2-continuous/gp-pi2-capture tools
sudo /opt/gp-pi2-continuous/gp-pi2-capture inspect --interface wlan1
```

Installation alone **does not authorize a new network**. The enabled supervisor
waits in `READY_AWAITING_SCOPE` until a local operator approves a scope.

## Authorize each engagement locally

Use a short non-sensitive engagement label. These commands are examples of
operator actions, not permission to capture any particular client's network.
Run only after obtaining the network owner's authorization.

For explicitly approved CIDRs, repeat `--cidr` as needed:

```sh
sudo /opt/gp-pi2-continuous/gp-pi2-capture approve \
  --engagement owned-test --interface wlan1 \
  --cidr 192.168.1.142/32 --cidr 192.168.1.165/32 --ack-authorized
```

Those addresses reproduce the observed Pi/Mac endpoint scope only; inspect again
if DHCP has changed either address. To approve the entire directly connected
network instead, review `inspect` first, then use the broader option:

```sh
sudo /opt/gp-pi2-continuous/gp-pi2-capture approve \
  --engagement authorized-client --interface wlan1 \
  --connected-subnets --ack-authorized
```

`--connected-subnets` explicitly grants all observed non-link-local prefixes on
that interface. It is never inferred merely from connecting the Pi. Other
interfaces and routed/third-party networks are not automatically authorized.
IPv4/ARP and IPv6 filters require **both endpoints** within the approved CIDRs.
DNS/other remote infrastructure must be explicitly included if outside that scope.
No shell strings or arbitrary BPF expressions are accepted.

Approval is standing **passive** authority until locally revoked or the approved
boot/link context changes. A supervisor/service restart on the unchanged link
can resume it; a hardware reboot or carrier reconnection requires local approval
again. The supervisor itself remains enabled and ready. This prevents a reused
client subnet or stale gateway cache from silently admitting a different network.
It does not
authorize port scans, exploits, HAK5 payloads, cloud dispatch or containment.
Those require a separate technique-specific active engagement.

Network binding observes the boot/link carrier epoch, interface MAC, connected prefixes, gateways and cached
gateway MACs and/or Wi-Fi BSSID. DHCP address changes within the same prefixes
need not change this identity; new networks/BSSIDs pause capture.
These are observational identifiers, not cryptographic network identity.
The operator should stop capture before physically moving networks.
Route/link/address events interrupt capture for recheck, with periodic identity
checks as a fallback. Detection is bounded polling/event observation, not proof
that no packet could ever cross a physical transition.

An isolated mirror/TAP without a gateway/BSSID needs `--isolated-link`. Its grant
is tied to the current boot and link carrier epoch; reconnect/reboot requires
fresh approval. `--promiscuous` is a separate explicit option for an authorized
mirror/TAP; no monitor mode or wireless reassociation is performed.
Ordinary Wi-Fi cannot see all unrelated switched unicast traffic.

## Continuous storage and operator administration

One tcpdump process streams classic PCAP into the supervisor; 60-second or
16-MiB segment rotation **does not restart capture**. Network changes, revocation,
errors, service restart or storage stops can create gaps, which are not called
gap-free or lossless capture. Parsed tcpdump counters expose reported kernel
drops; unavailable counters remain unknown rather than zero.

Snaplen is 256 bytes. This supports metadata-oriented mapping but is not full
application reassembly. Prefixes may contain sensitive payload or credentials.
No raw PCAP, scope or archive metadata is uploaded by this controller.

```text
/var/lib/gp-pi2-continuous/
  active-policy.json
  status.json
  audit.jsonl
  engagements/<engagement>/<network-fingerprint>/<session>/
    segment-00000001.pcap
    segment-00000001.json
```

Private directories are 0700 and evidence is 0600. Sessions are unique, closed
PCAPs are never overwritten, and exact SHA256/byte counts plus policy/network/
release bindings accompany each closed file. The local audit chain retains the
approval preimages. These are unsigned local checksums, not fleet-key receipts,
hardware attestation or compliance certification.

**There is no automatic retention deletion.** Finalization renames/links a
temporary file into its completed name without discarding its bytes; JSON
status/policy snapshots may be atomically updated. Existing capture folders
outside this namespace remain untouched. Crash remnants stay `.partial`, with
a bounded, explicitly truncated inventory; they are never silently promoted.

Default minimum free space is 512 MiB, configurable at approval with
`--reserve-mib` (64–65536). Capture pauses rather than filling the disk or deleting
older evidence. After authorized administration frees space, the same unchanged
approved policy can resume on its matching network.

```sh
sudo /opt/gp-pi2-continuous/gp-pi2-capture inventory
sudo /opt/gp-pi2-continuous/gp-pi2-capture status
sudo /opt/gp-pi2-continuous/gp-pi2-capture acceptance
sudo /opt/gp-pi2-continuous/gp-pi2-capture stop
```

`stop` durably revokes policy; check fresh status for `captureRunning: false`.
The supervisor and telemetry remain on, ready for the next approval.
`verify --file <relative-archive-path>` rechecks a selected closed PCAP's full
bytes, framing, packet count and metadata bindings without printing payload.

`acceptance` needs a fresh matching service PID, running controller/reporter,
matching current network/policy, actual packets in a verified closed segment,
and observed drop counters. It reports bounded native-path acceptance separately
from remaining physical qualification, never an unconditional “fully qualified”.

For the already authorized, directly connected MacBook validation, build
`python3 scripts/pi-telemetry/build-pi2-continuous-capture.py --qualify-current-macbook`.
The generated `pi2-continuous-capture-accept-console.sh` approves only the current
Pi source address and the known MacBook address as /32 scopes. It refuses to
replace an existing capture, makes exactly one TCP connection to Mac port 8080,
then waits 70 seconds and requests native acceptance. It leaves continuous capture
approved on that exact scope; it does not grant the whole LAN or auto-delete data.
Run only while the Pi and owned Mac remain on that authorized direct network.

## Recovery

The installer restores its previous managed configuration if activation fails;
it never rolls back or deletes captured evidence. To deliberately return to the
original Node service, first issue `stop`, stop **only** `gp-pentest-pi.service`,
and move the managed `90-gp-continuous-capture.conf` outside all systemd include
directories into a root-private backup. Then daemon-reload and start that unit.
The original unit/source/credentials remain available. Do not reapply the older
readiness-only capture/service handoffs to this upgraded entrypoint.

## Workspace tests

```sh
python3 scripts/pi-telemetry/test-pi2-continuous-capture.py
python3 scripts/pi-telemetry/test-pi2-macbook-pcap.py
```

Tests use fixtures and mocked host installation. The Linux orphan-process test
creates and kills only disposable Python children; it does not capture traffic.
