# Managed services for the verified Pi 1 encoder and Mac Path C receiver

Start with the [operations manual](../../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md),
WI-NUC-03 and the [Pi 1 controlled setup plan](../../../docs/offline-edition/PI1_NUCLEUS_CONTROLLED_SETUP_PLAN.md).
This procedure follows the physical acceptance that used the signed Pi 1 candidate
(manifest `3df5b846…`) and an isolated Mac Path C decoder on `127.0.0.1:7342`
behind the nginx TLS route on port `8443`. It makes that loop persistent across
reboots. It does not re-run acceptance, admit a capture or change any identity.

| Host | Tool | Managed service |
|---|---|---|
| Pi 1 (Linux ARM64, root) | `pi1-encoder-service.mjs` | existing `gp-nucleus-encoder.service`, updated in place |
| Mac Hub (logged-in Hub user, not root) | `mac-path-c-receiver-service.mjs` | user LaunchAgent `com.guardianposse.nucleus-path-c-receiver` |

Both tools use only Node built-ins (Node 22 or later). Copy this directory to
each host through the existing approved transfer path and check its SHA-256
values against the merged source before use.

## What each tool guarantees and refuses

- **Exact-target approval.** `apply`, `restart-check` and `rollback` require
  `--approve-target HOST:ID12`, where `ID12` is the first 12 hex characters of
  the SHA-256 of the machine identity (`/etc/machine-id` on Pi 1,
  `IOPlatformUUID` on the Mac). The live hostname and full identity hash must
  both match the private configuration. `plan` prints the required string.
- **Signed runtime (Pi 1).** The publisher Ed25519 signature over
  `candidate.json`, the pinned publisher key ID and the full manifest digest are
  verified, then the candidate's own manifest-listed `verify-candidate.mjs`
  re-checks every byte. The managed unit repeats that byte check in
  `ExecStartPre` on every start, including after reboot.
- **Pinned runtime (Mac).** The receiver entry and `nc2Binary.js` must match
  the SHA-256 pins recorded at acceptance.
- **Owner-only credentials.** The Pi environment file, file-backend private
  key and sequence state must be `0600`, single-link and owned by the
  existing service account; the encoder must bind loopback; no inline key, TLS
  bypass or silent file fallback is accepted. On the Mac, the field token stays
  in the owner-only `.env` inside the private working directory; the plist
  contains no secrets and fixes `127.0.0.1:7342` and decoder mode.
- **Path C policy.** Both policies must pin distinct source, receiver and
  operator Ed25519 keys, a private absolute state directory and
  `activeAdmissionHashes: []`. Admission activation remains a separate,
  just-in-time Gate E action.
- **Preservation.** The Pi tool keeps the original `User=`/`Group=` exactly,
  refuses drop-ins and refuses if the original unit hash differs from the
  recorded value. The Mac tool records PIDs and liveness for ports `8080`,
  `7340` and `7341` and fails verification if any changes. Neither tool edits
  nginx, rotates keys, touches Path C state, receipts, queues or codebooks, or
  signals another process.
- **No automatic rollback.** A failed start is reported with the exact
  rollback command. Rollback needs its own approval.

Receipts written under `receipts/` in the private backup directory are
unsigned, checksummed local records. They are not signatures and do not by
themselves constitute physical acceptance.

## Private configuration

Create one owner-only JSON file per host from the examples in `examples/`.
Use values from the accepted run's private records only; never invent them.
Keep these files, backups and receipts outside the repository, out of nginx
include directories and out of chat.

## Pi 1 sequence (as root)

1. `node pi1-encoder-service.mjs plan --config CONFIG` — no changes. Confirm
   `originalMatchesExpected`, `serviceAccountPreserved`, the candidate result,
   `activeAdmissionCount: 0` and the rendered unit.
2. `node pi1-encoder-service.mjs apply --config CONFIG --approve-target HOST:ID12`
   — backs up the original unit, writes the managed unit, `daemon-reload`,
   enables if needed, restarts, then checks health, a stable main PID, no
   automatic restarts during the stabilization window. It also records an
   unauthenticated probe of the Mac receiver route (`401` from the Mac field
   process). That probe is observational (`affectsStatus: false`): the Pi
   status reflects the Pi service only, and the Mac tool verifies the Mac side.
   Check `receiverRoute.reachedFieldProcess` before claiming the loop is up.
   Record `backupDirectory`.
3. `node pi1-encoder-service.mjs restart-check --config CONFIG --approve-target HOST:ID12 --backup DIR`
   — the PID must change and all checks pass again.
4. `node pi1-encoder-service.mjs rollback --config CONFIG --approve-target HOST:ID12 --backup DIR`
   — restores the exact original unit bytes, mode and enablement. The original
   unit launched a missing legacy file, so this restores a **failed** baseline.
5. Repeat step 2 to return to the managed service, then step 3 or `verify`.
6. After an approved reboot, run `verify --config CONFIG --backup DIR`.

## Mac sequence (as the logged-in Hub user)

1. Stop the isolated acceptance receiver on `7342` yourself, through the same
   terminal or supervisor that started it. The tool refuses to start while
   anything listens on `7342` and never stops a process for you.
2. `node mac-path-c-receiver-service.mjs plan --config CONFIG`.
3. `apply --approve-target HOST:ID12` — writes the LaunchAgent, enables and
   bootstraps it, waits (bounded) for launchd to spawn the process, requires
   exactly one launch, then checks health, a stable PID, that the `7342` listener
   is the agent, that `8080`/`7340`/`7341` are unchanged and that
   `https://…:8443/path-c/receive` reaches the field process (`401` without
   credentials; `502` means the upstream is down).
4. `restart-check … --backup DIR` (`launchctl kickstart -k`).
5. `rollback … --backup DIR` — boots out the agent, moves the plist into the
   backup directory, confirms `7342` is released and the Hub ports are unchanged.
6. Repeat `apply` and `verify`.

The LaunchAgent starts at the Hub user's login. Reboot persistence therefore
depends on the existing Mac Hub automatic-login and startup configuration; check
it with `verify` after an approved reboot rather than assuming it.

## Tests

`node --test scripts/offline/nucleus-service-promotion/*.test.mjs` exercises
both tools off-target with fake systemd, launchd, lsof and HTTP and real files,
permissions and signatures. Passing tests are not evidence about either host.
