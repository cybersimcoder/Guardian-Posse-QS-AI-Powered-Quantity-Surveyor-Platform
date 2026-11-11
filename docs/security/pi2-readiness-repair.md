# Pi2 targeted readiness repair

## Scope and limits

This is an operator-reviewed **source repair candidate**, not a signed customer
release, production acceptance or active pentest authorization. The active scanner
is deliberately unavailable in this profile. Do not represent it as restored.
No environment variable unlocks active commands.

The repaired agent permits only `status_check` through the existing C2 authorization
and result path. All other commands receive an explicit error before any tool or
command authorization call. Scheduled capture and neighbor-cache harvesting are
removed. Direct `pcapSnapshot()` calls fail closed. Existing check-in and cached
USB-attachment reporting remain; restarting would resume that outbound reporting.

The self-test runs before enrollment/key reads or Hub initialization and makes no
network requests. Its PASS is a local source-behavior check, not device identity,
signed receipt delivery, Hub connectivity or stop/reboot acceptance.

## Workspace preparation

From the workspace root:

```bash
node --test scripts/pi-telemetry/test-pi2-readiness.mjs
python3 scripts/pi-telemetry/test-pi2-readiness-repair.py
node scripts/pi-telemetry/export-pi2-readiness.mjs
```

The exported folder is `generated-artifacts/pi2-readiness-candidate`.
Download that folder through the workspace Files interface and transfer it through
the operator's existing approved Pi2 access. No clone URL, SSH identity or new
credential is assumed. No installer should be run.

Compare the transferred files to the SHA-256 pins provided separately by the
reviewer. The manifest is an inventory, **not an independent trust root**. Checksums
are not release signatures. Do not run a transferred helper with sudo until its
bytes have been compared to the independently supplied helper pin and reviewed.

## Pi2 check, then explicit source replacement

Prerequisites: existing Linux ARM64 Pi2, Python 3, `/usr/bin/node` and
`/usr/bin/systemctl`. Missing prerequisites block; do not install anything.
Keep `gp-pentest-pi.service` stopped. Other services remain unchanged.
Do not reboot during this handoff: existing boot enablement is unchanged.

From the transferred folder, first verify the helper and agent against the
reviewer's independent pins, before executing either file:

```bash
printf '%s  %s\n' \
  EXACT_HELPER_HASH apply-pi2-readiness.py \
  EXACT_AGENT_HASH agent.js | sha256sum -c -
```

Stop on any mismatch. Then run the default read-only check:

```bash
python3 -I apply-pi2-readiness.py --candidate agent.js --expected-sha256 EXACT_AGENT_HASH
```

Expect `CHECKED_NOT_APPLIED`. Only after reviewing that result, use this guarded
apply sequence. It copies the two files into a unique root-only staging directory,
rechecks both pinned hashes there, then runs the verified helper in isolated Python
mode. It does not elevate a mutable Downloads script directly.

```bash
STAGE=$(sudo /usr/bin/mktemp -d /var/tmp/gp-pi2-readiness.XXXXXX) &&
sudo /usr/bin/install -m 0600 apply-pi2-readiness.py agent.js "$STAGE/" &&
sudo /bin/sh -c '
  cd "$1" || exit 1
  printf "%s  %s\n" \
    EXACT_HELPER_HASH apply-pi2-readiness.py \
    EXACT_AGENT_HASH agent.js | /usr/bin/sha256sum -c - || exit 1
  exec /usr/bin/python3 -I apply-pi2-readiness.py \
    --candidate agent.js --expected-sha256 EXACT_AGENT_HASH --apply
' sh "$STAGE"
```

The explicit apply operation:

- Requires the stopped unit and its exact declared Node/script entrypoint.
- Requires the previously observed legacy source digest.
- Checks candidate syntax and its local self-test without inheriting credentials.
- Creates a unique private backup under `/var/backups`.
- Retains the root-only staging directory and an update lock for safe local custody.
- Preserves original source owner/group and ordinary access permissions.
- Checks parsing in the installed directory's package context.
- Rechecks the old source, atomically replaces only `agent.js`, and verifies readback.
- Leaves the service stopped. Does not edit `.env`, enrollment, keys, systemd units,
  network settings, PCAP files, other agents or any campaign.

On failure, keep the service stopped and retain the backup. Do not automatically
restore or start the old source: it is the source whose capture behavior is under
review. If replacement completed before a final check failed, readback and manual
review are required; a failed report does not imply automatic rollback.

## Remaining native acceptance

1. Collect the read-only check report, then the explicit apply report.
2. Independently confirm installed hash and `inactive/dead`, `MainPID=0`.
3. Before startup, separately approve resumed Hub check-in/USB reporting and review
   the existing config locally; do not paste keys, environment or full unit contents.
4. Start only the reviewed readiness agent under supervised operator control.
   Observe it through at least the former five-minute capture interval. Check
   capture process names and file metadata only; do not open/upload packet contents.
   No new capture is expected, but absence of three known process names alone is
   not exhaustive evidence of stopped collection.
5. Demonstrate stop and independently confirm its service/process-group exit.
   This validates readiness-agent stopping, not cancellation of an active scanner.
6. Qualify current owner-bound signed reporting and the actual receiving Hub.
7. Approve a fresh exact-target, exact-route, bounded-time HTTP baseline. Do not
   reuse the expired engagement or the historical `192.168.68.*` addresses.

Full active pentesting additionally requires signed, replay-safe dispatch bound to
the enrolled key, destination/technique checks, current campaign authority and
tested running-job expiry/revocation. Existing pre-execution bearer checks alone
do not meet those gates. No scan or capture is authorized by this repair.
