# SpiderClaw: original-Hub reader recovery

This flow repairs a retained legacy/unbound or expired **read-only observation**
credential. It is not enrollment, human-account recovery, remote/VPN pairing,
command approval, a shared-server-key reset, or Apple/Windows release signing.
These source checks do not qualify an installed Mac or prove native GUI behavior.

## Before approval

1. Use the original installed Hub and the same desktop OS account. Preserve its
   configuration, reader key and evidence; do not clear the existing pairing.
2. Establish the original numeric-loopback API address from installed records
   (for example `http://127.0.0.1:8080/api`), not discovery or a newly selected
   destination. Confirm `GP_LOCAL_HUB_ID` independently in the original Hub's
   configuration. An old reader alone cannot prove Hub provenance.
3. In Jacob's **SpiderClaw · read-only connection** section, expand **Review an
   older reader key or renew expired access**. Enter those exact original
   details and choose **Prepare operator review**. This makes no network call.
   A bound reader cannot be rebound by changing the entered address.
4. The original Hub operator compares the displayed retained SHA-256 fingerprint
   against the existing `spiderclaw_observer_pairing.credential_hash` and original
   installation records. A null legacy `hub_id` is a missing provenance claim,
   **not** an inferred binding. Approve only if independent records establish
   this original Hub. If they cannot, stop; preserve the evidence for manual
   investigation.

## Independent operator approval

The desktop displays a command containing public request identifiers and
fingerprints, **not keys**:

```text
node artifacts/api-server/dist/approveObserverRecovery.mjs REQUEST_FROM_DESKTOP
```

Run it interactively from the original installed runtime root with the Hub's
existing database configuration loaded by its normal operator environment.
For source-only development the equivalent is:

```text
pnpm --filter @workspace/api-server exec tsx src/cli/approveObserverRecovery.ts REQUEST_FROM_DESKTOP
```

Do not copy shared server credentials into Jacob or the command. Approval needs
independent database/OS operator authority: no HTTP endpoint, browser session,
automatic installation session, reader, relay or node key can approve it.
The CLI requires the supported native Apple Silicon Hub mode and an interactive
terminal, rejects managed environment readers, and compares the requested Hub ID
to `GP_LOCAL_HUB_ID`. It displays the exact original API and both fingerprints
and requires typing `approve HUB_ID ORIGINAL_API` with deny as the default.
Typing is an attestation, not cryptographic proof of legacy provenance.

The shipped CLI is a build entry, not a new server or service. If the installed
Hub does not contain that entry, install an independently qualified build before
proceeding; do not bypass the gate or clear the database row.

## Finish and interruption handling

Choose **Finish approved recovery** in the same desktop account. Approval is
valid for ten minutes and may be explicitly reviewed again with the same command
if it expires before use. The Hub atomically replaces only the matching reader
and records completion. It retains the complete old database row and all approval
events; it never deletes an observation or governance receipt.

The replacement key is generated and saved privately **before** exchange. Requests
contain only fingerprints. The network never issues a plaintext key that could be
lost with a response. The desktop installs its saved replacement and binding
together by an atomic config rename after an exact-Hub acknowledgement.

If interrupted, reopen Jacob in the same OS account and finish again. The request
and candidate are reused; retries never extend the reader's one-hour expiry.
An acknowledgement recovered after expiry restores local custody but is labeled
**expired**. Prepare a new review to obtain fresh authority. Completed local
journals are archived before subsequent renewals and retain old keys privately;
do not upload them or attach them to support exports.

Changed Hub/account/reader, mismatched fingerprints, a managed reader, denial,
missing approval, or persistence errors fail closed. A conflicting reader is
never overwritten, even after approval. A pending recovery cannot be silently
retargeted or discarded; preserve it for original-Hub operator review.

## Source qualification

Focused native tests cover unbound and bound readers, private-account journals,
restart at each commit boundary, response loss, denial, redirected-fetch policy,
malformed acknowledgement, expiry, settings races and retained renewal evidence.
Server tests use a disposable PostgreSQL cluster with synthetic values, exercising
real transactions, competing approvals, retained preimages, rollback, expiry,
service reconnection and native-only HTTP denial. No production or installed-Hub
credentials/data are used. Real native terminal and Electron interaction remain
separate installed-device acceptance.
