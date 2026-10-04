# Mac Hub automatic verification lane

## Approved scope

Automatic: verification, authenticated evidence reads, SHA-256 hashing, receipt
chain checking, and private monitor-observation recording.
System changes remain human-approval-required. There are no tool dispatch,
approval, policy activation, remediation, installation or schema-write calls.

This lane does not govern every application. The local protocol currently covers
project registration receipts only; online checks cover the selected Governor
project export. Signing, native enforcement and device acceptance are not implied.

## Two independent running paths

- The Hub operator view checks the selected owned project every ten seconds while
  the browser is open. Reports include a digest of the complete received JSON,
  not just the parsed receipt subset. Failed/stale reads hide the current digest.
- The separately built Mac monitor can repeat checks without a browser while its
  process runs. It does not install launchd supervision or prove reboot survival.
  Online source failures do not suppress the separately selected offline checks.

## Credentials and target configuration

Configuration contains metadata only. Do not put tokens, passwords or keys in it.
Its file must be owned by the running user, mode 0600, regular/non-symlink, and
at most 64 KiB. It has exactly:

- `schema`: `gp.hub.governance-monitor-config.v1`
- `intervalSeconds`: an integer from 30 through 3600
- `targets`: one through twenty explicitly selected targets

Each target has `mode` (`offline` or `online`), `apiBase` (origin only),
`projectId` (an existing authorized positive integer), and `credential`.
`credential.service` and `credential.account` identify an **existing,
operator-selected** macOS Keychain generic-password item holding that source's
current session bearer. The monitor only reads it; it does not create, rotate,
copy or provision credentials. No Keychain identifiers or project IDs are guessed.

Offline targets additionally require `localOwnerId`, the existing platform UUID
verified through the Hub's `/api/platform/me`. Only loopback origins are allowed.
Online targets require HTTPS and must omit `localOwnerId`. Their project access
is authorized by the online Governor endpoint. A local token is not exchanged
for cloud access, and matching emails never join accounts.

Tokens are read afresh each cycle. Expiry, revocation, unavailable Keychain
items, HTTP errors, owner/namespace mismatch, invalid JSON, oversized exports
or missing cryptographic support produce unavailable/invalid observations.
The monitor does not refresh sessions by password or bypass authentication.

## Source preparation and separately approved Mac use

The workspace build command produces portable Node ESM files without runtime
package dependencies:

    node scripts/offline/build-hub-governance-monitor.mjs /operator-selected/new/private/build-directory

Only a separately verified transfer may take those files to the Mac. Build
checksums are not signatures. Review exact bytes and the intended API origins.
Native execution requires Node 22 or later on macOS; the CLI refuses to run on
a cloud Linux host. Configuration-only validation does not access credentials
or the network:

    node hub-governance-monitor.mjs --check-config --config /exact/private/metadata.json

After configuration, credential custody, output destination and runtime approval,
`--once` or `--run` may replace `--check-config`, with `--output` pointing to an
operator-selected **new** private directory. These modes perform the approved
GET-only checks and record observations. No native command is approved merely
because it appears in this document.

Existing output directories and journals are never overwritten. The journal
is append-only and fsynced, capped at 16 MiB or 10,000 records; reaching the cap
stops the monitor rather than deleting history. Restart requires a separately
selected new output directory. SIGINT/SIGTERM stop the current run. A successful
cycle is not evidence that launchd supervision, reboot recovery or physical stop
behavior has been accepted.

## Production gates still required

Verify which fresh source exists on the Mac, retain dirty working source/state,
check every target preimage and new-file absence, stage off the live directory,
review the additive database schema and backup, complete native builds, and
separately approve any service cutover. Preserve both existing readiness
exceptions, changed probe source, startup script, lockfile, keys and receipts.

Keep monitor checks and their unkeyed observation chain distinct from primary
Governor receipts, signed CRTA proof, online relay acknowledgements and actual
resource-access enforcement. No release signature or native acceptance has been
provided. A workspace test pass does not make the offline release production-ready.