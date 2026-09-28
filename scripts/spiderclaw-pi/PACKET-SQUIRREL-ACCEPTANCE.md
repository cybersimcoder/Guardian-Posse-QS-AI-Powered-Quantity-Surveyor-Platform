# Packet Squirrel v1 save-path acceptance

## Current status

**Hardware acceptance: NOT RUN.** The software fixture tests do not prove the
physical device's mount label, firmware layout, or a real transfer. No active
capture is part of this checklist.

## Preconditions

- Use a Guardian Posse-controlled Packet Squirrel v1 and Pi2.
- Confirm the engagement permits the intended passive capture and file handling.
- Use an already-existing, authorized, non-sensitive `.pcap` or `.pcapng` file
  on the device. Do not start a new network capture for this save-path test.
- Install the Pi2 bundle. The script must be at
  `/opt/spiderclaw/loot-sync.sh`; the transfer unit
  `/etc/systemd/system/gp-loot-sync.service` is an offline-only,
  disabled-by-default oneshot. Its shared-key path accepts only `localhost` or
  literal loopback/private LAN IP Hub targets. Public hostnames/IPs—including
  hosted Hub URLs—are rejected before the legacy PCAP POST; the hosted legacy
  endpoint returns 410 and must not be used.
- Configure `KOJIE_API_KEY` separately in root-owned
  `/etc/spiderclaw/loot-sync.env` (mode `0600`), or install using
  `--loot-api-key-file=<root-readable mode 0400/0600 file>`. This is a Hub loot
  API credential; it is not the pentest C2 key or the Ed25519 Pi2 signing key.

## Manual device check

1. Select the correct Hub path. The legacy `gp-loot-sync.service` is only for
   an offline Hub at `localhost` or a literal private LAN IP and must never
   target a hosted/public URL. For hosted Hub storage, use the signed Pi2
   handoff below.
2. In Packet Squirrel Arming Mode, attach the device and wait for the operating
   system to mount it. Confirm the actual mount with `lsblk -f` and `findmnt`.
   The script searches for `squirrel`, `Squirrel`, `SQUIRREL`, or
   `PacketSquirrel` under standard mount bases and checks `loot/`, `captures/`,
   then `pcap/`. Do not assume a layout that the attached device does not show.
3. Record a source-file digest and size:

   ```bash
   sha256sum "/media/pi/squirrel/<actual-folder>/<capture.pcap>"
   stat -c '%s' "/media/pi/squirrel/<actual-folder>/<capture.pcap>"
   ```

   Replace the example path with the mount and filename found on this device.
4. Start only the one-shot copy/upload after the mount is ready:

   ```bash
   sudo systemctl start gp-loot-sync.service
   sudo systemctl status --no-pager gp-loot-sync.service
   sudo journalctl -u gp-loot-sync.service --no-pager -n 80
   ```

   This transfers existing capture files only. It does not start Packet
   Squirrel capture, run a scan, or execute a C2 command.
5. Verify the output reports a matching complete size and SHA-256. On the Pi,
   compare the source against the saved local copy in `/var/gp/pcap/`:

   ```bash
   sha256sum "/media/pi/squirrel/<actual-folder>/<capture.pcap>" \
     "/var/gp/pcap/<reported-squirrel-filename.pcap>"
   stat -c '%s %n' "/media/pi/squirrel/<actual-folder>/<capture.pcap>" \
     "/var/gp/pcap/<reported-squirrel-filename.pcap>"
   ```

   Both hashes and sizes must match. If checking the remote Hub copy, download
   it through the authorized Hub operator interface and run the same
   `sha256sum` comparison against that downloaded file.
6. Confirm the Hub's response named the same generated filename and returned
   the same complete digest and size. A LOOT-CR metadata receipt is only
   reported after this exact acknowledgement.

## Bash Bunny regular loot collection

For an operator-invoked local collection of existing Bash Bunny `loot/` files,
mount the device first and run:

```bash
sudo /opt/spiderclaw/loot-sync.sh --device bashbunny --loot-dir /var/gp/loot
```

The script requires a detected mount and stores files beneath a unique
`/var/gp/loot/bash-bunny-*` directory, preserving relative paths. Symlinks and
unsafe entries are rejected. Each staged file is atomically created without
overwriting an existing path, then its complete size and SHA-256 are verified;
source bytes remain on the device. Local collection does not send remote
metadata by default. To request a metadata receipt, explicitly opt in only for
a loopback/private-LAN Hub:

```bash
sudo /opt/spiderclaw/loot-sync.sh --device bashbunny \
  --loot-dir /var/gp/loot --hub-url http://192.168.1.20 --offline-only
```

Public/hosted targets are rejected for the shared-key request. A directory that
merely resembles a mount does not count as a successful live sync. The signed
hosted-evidence helper below remains the hosted path for Packet Squirrel PCAPs;
this Bash Bunny collection does not enable payload execution or other device
tasks.

## Failure/retry check

Use the fixture—not an actual capture—to exercise an interrupted upload and a
wrong-hash acknowledgement:

```bash
bash scripts/offline/test-loot-sync-squirrel.sh
```

Both scenarios must fail without a success receipt, and verified local staging
copies must remain available for a later retry. Two fixture captures with the
same source basename also verify that names cannot collide or overwrite each
other.

## Signed Pi2 evidence handoff

The preferred owner-bound evidence path uses the enrolled Pi2 Ed25519 key and
does not require either the legacy `KOJIE_API_KEY` or `PENTEST_API_KEY`.

Both installed signed-enrollment formats are supported, without key copying or
auto-detection between key locations:

- SovereignPi field agent: use
  `/var/lib/sovereignpi-pi2/enrollment.json` and the matching private key at
  `/etc/sovereignpi-pi2/ed25519-private.pem`. The helper checks active Ed25519
  status, exact node/key IDs, and the enrolled public-key fingerprint.
- Installed Pi fleet agent: `/etc/pi-fleet/agent.json` must have `enrolled:
  true` and `keyId` exactly `<nodeId>-ed25519`; use its existing private key at
  `/var/lib/pi-fleet/identity-ed25519.pem`. Since the currently installed
  `agent.json` does not persist an enrollment fingerprint, first obtain the
  key fingerprint read-only with
  `sudo /usr/local/sbin/pi-fleet-agent identity-status`, then pass it explicitly
  with `--fingerprint`. The helper verifies that value against the selected
  private key before signing. Never copy either private key to the other
  location or use a default SovereignPi path for a fleet identity.
- The `campaignId` identifies an approved passive campaign immutably bound to
  this enrolled node's owner. The Hub enforces owner/key binding and current
  campaign authorization; a key or campaign ID alone is not authorization.
- The signed helper is installed at
  `/opt/spiderclaw/pi2-evidence-upload.sh`.

After mounting the Packet Squirrel, invoke the helper explicitly:

```bash
sudo /opt/spiderclaw/pi2-evidence-upload.sh --campaign-id <approved-campaign-id>
```

For an existing Pi fleet agent, pass its real paths explicitly:

```bash
sudo /opt/spiderclaw/pi2-evidence-upload.sh \
  --identity-file /etc/pi-fleet/agent.json \
  --private-key /var/lib/pi-fleet/identity-ed25519.pem \
  --fingerprint <sha256-from-pi-fleet-agent-identity-status> \
  --campaign-id <approved-campaign-id>
```

If the mounted device contains multiple PCAPs, select exactly one:

```bash
sudo /opt/spiderclaw/pi2-evidence-upload.sh \
  --identity-file /etc/pi-fleet/agent.json \
  --private-key /var/lib/pi-fleet/identity-ed25519.pem \
  --fingerprint <sha256-from-pi-fleet-agent-identity-status> \
  --campaign-id <approved-campaign-id> \
  --file "/media/pi/squirrel/captures/<capture.pcap>"
```

It copies and verifies the file under
`/var/lib/sovereignpi-pi2/evidence-staging/`, signs the exact v1 receipt with
the enrollment key, and posts raw bytes to
`/api/telemetry/pi2/evidence/upload`. The local PCAP and signed receipt are
retained after success or failure. For an interrupted upload, retry with the
same staged receipt/nonce:

```bash
sudo /opt/spiderclaw/pi2-evidence-upload.sh \
  --campaign-id <approved-campaign-id> \
  --retry-staged /var/lib/sovereignpi-pi2/evidence-staging/<staged-file.pcap>
```

The helper reports success only for an exact node/campaign/filename/hash/size
acknowledgement and a recognized owner-scoped `storageMode`
(`hub-local-filesystem` or `app-storage`). If the Hub omits or changes any of
these fields, the local copy remains staged and no success is reported. The
legacy `gp-loot-sync.service` stays available for offline use and remains a
separate shared-key path; it is not substituted for the signed handoff.

Run the offline signed-protocol fixture with:

```bash
bash scripts/spiderclaw-pi/test-pi2-evidence-upload.sh
```

Record the hardware model/firmware, mount path/layout, source/Hub SHA-256 and
byte counts, transfer result, retry result, and operator/date after the
physical check. Until these fields are completed with attached hardware, the
status remains **NOT RUN**.