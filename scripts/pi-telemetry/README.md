# Secure Pi enrollment (MacBook Pro M5 Hub + Mac Mini Edge)

For production preparation, start with [PRODUCTION-HANDOFF.md](PRODUCTION-HANDOFF.md).
These installers are host-mutating tools, not signed release media or production
acceptance. Do not run them over the existing Pis merely to obtain diagnostics.

Physical connectivity is not cloud enrollment. A Pi is shown online only after
the API accepts its Ed25519-signed v1 heartbeat and authenticated freshness is
within the dashboard window.

1. On the already-connected MacBook Pro M5 Hub, sign in as an administrator and
   open **Pi Fleet → Add a Pi**. Choose **Sovereign Pi** (stable
   `pi1-sovereign`) or **Pentesting Pi** (stable `pi2-pentesting`).
2. Set **Mac Hub / cloud API base URL** to the operator's actual reachable API
   base. Do not guess a public hostname. HTTPS is required for cloud URLs.
   HTTP is accepted only for an explicit private/loopback Hub address and is
   warned as cleartext.
3. Copy the installer instruction separately from the ticket. On the target
   Raspberry Pi, from a checked-out product repository, run the installer as
   root. It creates an Ed25519 key locally under `/var/lib/pi-fleet` with
   mode 0600; the private key is never uploaded.
4. At the installer's silent prompt, paste the ticket. Tickets are single-use
   and expire after 30 minutes. Never put one in a command, URL, environment
   variable, file, or process arguments. Press Enter to finish an offline
   installation without enrolling; the local Ed25519 identity is prepared and
   enrollment remains pending until the installer is rerun with a valid ticket.
5. After enrollment is accepted at `/api/telemetry/pi2/enroll`, the agent sends
   signed canonical v1 receipts to `/api/telemetry/ingest`. Sequence and prior
   receipt hash are persisted atomically; a failed receipt stays in the
   immutable spool and is retried byte-for-byte.
6. Keep the Pi, MacBook Hub, and Mac Mini Edge on their intended LAN/VLAN.
   The Edge does not replace enrollment: it may relay traffic, but only
   accepted signed heartbeats make either Pi online.

## On-device read-only evidence browser

When the installed `pi-fleet-agent.service` is running (including while
enrollment is pending or offline), it also serves a
small, read-only local evidence page at **http://127.0.0.1:8765/**. The service
binds to loopback only; it does not open a LAN listener and has no actions.
For remote operator access, create an SSH tunnel from the operator workstation:

```sh
ssh -L 8765:127.0.0.1:8765 <pi-user>@<pi-address>
```

Then open <http://127.0.0.1:8765/> on that workstation. The page reports local
enrollment configuration, the locally recorded signed-chain sequence/hash,
spool count/bytes, a recorded acceptance response (if one exists), the last
retry observation, the configured transport-security class, and agent/browser
service state. With HTTPS, the page describes the record as a
**TLS-authenticated Hub response plus a locally signed receipt**; this is not
proof of hardware identity. With the existing private-LAN HTTP option, it says
**reported acceptance over unauthenticated HTTP**, not verified Hub acceptance:
a man-in-the-middle can forge the response and can expose the enrollment ticket
in transit. Prefer HTTPS, including on trusted LANs. The installer continues to
permit explicitly configured private/loopback HTTP for existing deployments,
but that transport does not authenticate the Hub. An empty, missing, malformed,
or unsafe journal never becomes an acceptance claim. This browser intentionally
omits keys, tickets, payloads, file paths, and API credentials. It is a local
operator view, not the Hub's authoritative dashboard. No new collection is
operationally verified by this change.

This lightweight installer/browser is separate from the full SpiderClaw Pi1
UI on port 80. It does not replace or configure that UI. Generic Pi2 access to
this evidence browser is loopback/SSH-tunnel only; do not expose port 8765 on
the LAN or internet.

On Linux, after local identity preparation the installer also writes the
root-owned Avahi service `/etc/avahi/services/gp-pi.service`. The approved
`avahi-daemon` package must already be available. It advertises `_gp-pi._tcp` on port 22
with only `version=1` and the validated `role` TXT values, and asks systemd to
enable and start Avahi. This is a spoofable Bonjour discovery hint only: it
does not identify or authenticate a Pi and does not prove SSH is ready. It
contains no node/Home ID, key, ticket, or URL. Missing Avahi, an offline/systemd
failure, or a file setup problem now blocks fleet-agent replacement/activation.
Foreign, conflicting-role and symlinked service files are not replaced. The
installer enables Avahi and the fleet agent for OS boot; it does not install
packages or require network access to stage the announcement. Native cold-boot,
signed presence and actual enforcement still need separate acceptance.

To associate the Sovereign Pi with an owner-created Home ID, copy the ID shown
under **Home Networking → Small office**. On the *physical Sovereign Pi*, with
the signed fleet agent installed, run `sudo pi-fleet-agent set-home-id HOME-ID`
and then `sudo systemctl restart pi-fleet-agent.service`. Check
`sudo pi-fleet-agent identity-status` to confirm the ID was saved. This changes
only the local protected agent configuration; it does not change Wi-Fi or the
router. The next verified heartbeat signs the Home ID. It is the node's claim
of association, not independent proof of its physical location or Mac Hub link.
Never configure the Home ID on a different office's Pi.

## Optional passive Home Networking add-on (source/pilot only)

This is an opt-in local diagnostic add-on for an already-enrolled Sovereign
Pi1. It is not the separate `gp-home-network` appliance image and must not be
used to flash, re-image, or replace that appliance or the enrolled Pi's
operating system. Do not run its `build-image.sh`, `update-agent.sh`, or other
appliance provisioning scripts as an in-place upgrade.

From this checked-out source tree, on the physical Sovereign Pi, an operator
may explicitly install it with:

```sh
sudo bash scripts/pi-telemetry/install-pi-home-passive.sh install
```

The installer creates a separate versioned collector under
`/usr/local/libexec/pi-home-passive`, a private local data directory at
`/var/lib/pi-fleet/home-network-passive`, and its own systemd oneshot service
and five-minute persistent timer (`pi-home-passive-sample.*`). It is
idempotent; `update` stages a new content-addressed version and retains the
prior version; `rollback` switches only this add-on back to its prior version.
The installer fails rather than replacing conflicting/unmanaged add-on unit
files or paths. The collector is read-only except for atomically writing its
0600 local report. Installation and updates do not modify the fleet agent,
enrolled node key, agent configuration, fleet-agent systemd unit, other
services, router, or network configuration.

To stop the timer and remove only this marked collector version tree and its
matching systemd units, while preserving the private local report, run:

```sh
sudo bash scripts/pi-telemetry/install-pi-home-passive.sh uninstall
```

Uninstall requires the same verified enrolled Sovereign Pi1 identity and turns
off signed host-diagnostics reporting before removing the collector. If stopping
the timer fails, add-on files remain in place but reporting stays opted out. The
fleet agent, key, identity, and local report are retained. A later `install`
does not opt reporting back in; explicitly enable it again only after reviewing
a fresh local report. Uninstall refuses unmarked directories, unrecognized
units, or unmanaged files rather than deleting them.

Before touching installation paths, the installer requires Linux aarch64,
Raspberry Pi 5 model identification, a conservative reported-RAM floor for the
nominal 8 GB model (allowing reserved firmware memory), and a directly
verifiable root backing block device of at least 60,000,000,000 bytes. It fails
closed when the model or storage layout cannot be checked. A nominal 64 GB
card can expose fewer than 64 billion addressable bytes; the floor is 60
billion bytes and cannot verify the required A2 rating. This software gate
cannot verify an SD card's A2 rating, the official power supply, or
Ethernet-first physical connectivity; those remain operator/hardware checks.
Only the test suite's explicit `PI_HOME_PASSIVE_TESTING=1` mode accepts fixture
hardware values.

Measurements are limited to actual local host uptime, load, total/free memory, root
filesystem capacity/use, available interface names/state, cumulative RX/TX bytes
on the Pi's own interfaces since host boot, and thermal-zone-0
temperature when that kernel sensor exists and returns a validated value. If
`ip -j neigh show` is available, it records at most 32 valid kernel neighbour
cache IP/interface/state entries without MAC addresses. This is a bounded
observation of the host's existing cache—not an active scan, a complete client
list, or proof of reachability. Missing or invalid sources are explicitly
reported unavailable; no values are synthesized. Whole-network traffic volumes,
switched traffic, AP/router clients, Wi-Fi/RF signal, coverage, router metrics,
VLAN enforcement, and internet reachability are **not measured**. No packet
capture or traffic inspection is performed.

The passive collector **remains local-only by default** and never modifies the
fleet agent. A reviewed update of the enrolled Sovereign Pi's fleet agent can
opt in to the calculator transport after installing the passive add-on and
obtaining a fresh protected report:

```sh
sudo pi-fleet-agent set-host-diagnostics on
```

Use `sudo pi-fleet-agent set-host-diagnostics off` to stop including reports
in new receipts and sign an explicit disabled status. The enrolled agent signs a bounded subset of fresh host
diagnostics with its existing identity and sends it through the existing
`/api/telemetry/ingest` chain; queued receipts still replay unchanged.
It never sends the neighbour cache, IP addresses, or arbitrary collector
fields. A missing, stale, invalid, or unsafe report produces a signed
`hostDiagnosticsStatus` instead of calculator inputs. The collector and agent
remain separate and no restart is required after the on/off command. This
source change is **not installed on any Pi** and is not a signed production
release: physical install, versioned release media, device rollback and
end-to-end verification remain unqualified. The MINT Layer 3 policy remains
pilot-only. Host counters do not establish whole-LAN traffic or safety status.
No radiation instrument is connected; it requires its own documented
instrument adapter and calibration review before WRS can import live readings.

## MARSSIM survey dataset handoff (operator-imported, not a detector connection)

MARSSIM supplies survey design and statistical methods, **not** physical
readings. An operator with actual recorded readings can put a JSON file on
the enrolled Sovereign Pi, owned by root and mode 0600. It must contain
`schemaVersion: 1`, `surveyUnitId`, `nuclide`, `unit: "dpm/100cm2"`, an
`instrument` object with `manufacturer`, `model`, `serial`,
`calibrationRecordId`, `calibratedAt`, `calibrationValidUntil` (UTC ISO dates),
and `readings`: at least three `reference` and three `survey` objects,
each with numeric `value` and UTC ISO `recordedAt`. A reading must fall within
the *claimed* calibration window. CPM data is rejected, not converted.

On the physical Pi, after reviewing the import file and its calibration record:

```sh
sudo install -o root -g root -m 600 /path/to/reviewed-survey.json /root/marssim-survey.json
sudo pi-fleet-agent import-marssim-survey /root/marssim-survey.json
```

The second command accepts and normalizes the file to a private local store
and reports its Pi-computed source-file SHA-256. It refuses to overwrite a
survey import that still awaits an accepted signed receipt. The enrolled agent
signs the typed measurements through its existing queued receipt chain on its
next heartbeat; it submits the import when its hash differs from the most
recently acknowledged import and replays pending receipts byte-for-byte after
an outage. Kojie Tools can then
prefill MARSSIM WRS from the owner-scoped verified packet. The Pi file and its
calibration fields are **operator claims**, not detector-authenticated data or
independent calibration proof. The calculated WRS result is not an automatic
release decision. A live instrument adapter still needs a named device,
its output protocol, efficiency/background/geometry basis, and physical
qualification. No instrument or Pi has been connected in this workspace.

## Passive add-on installation notes

At completion, the installer reports the configured role/node ID and the
locally derived public-key SHA-256 fingerprint. It separately reports whether
its root-owned local state has a recent API acceptance for an Ed25519 heartbeat.
Confirm current reporting independently on the Hub. An
offline, unenrolled, or stale heartbeat is shown as pending/stale and does not
fail installation. This local status does not discover the peer Pi or prove
physical location. The read-only `pi-fleet-agent identity-status` command shows
the same local identity and last accepted heartbeat evidence.

If a ticket expires or enrollment fails, return to the signed-in dashboard and
issue a new ticket. Never reuse a consumed ticket.
