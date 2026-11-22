# Single-customer Composer staging rehearsal

**Status: not customer-ready.** The dedicated pilot serves the existing
Composer's restricted owner view. It does not install a Hub, qualify a release,
or expose the main application. Record source tests, protected-host rehearsal,
and customer acceptance separately. Use synthetic evidence only.

## Before allocating anything

Obtain approval for a nonproduction HTTPS hostname, dedicated staging deployment
and PostgreSQL database, a separate Clerk application for the exact origin,
and synthetic owner, replacement and support identities. Do not copy production
credentials or data. Confirm invitation-only signup in the staging identity
provider; the server also pins the invited user's immutable Clerk subject and
verified primary email. No email or subject supplied by a client grants access.

Run the pilot backend entrypoint only (`tsx src/white-label-pilot/start.ts` in
`artifacts/api-server`), not the standard shared API process or its scheduled
jobs. Build only the existing Composer pilot entrypoint with `NODE_ENV=production
GP_WL_PILOT_BUILD=1 BASE_PATH=/` and a valid build `PORT`. Point
`WL_PILOT_PUBLIC_DIR` to the resulting `dist/pilot`. The pilot build is
credential-free: the dedicated backend inserts only the staging
publishable key into the HTML shell at runtime. Supply the matching
identity-provider settings through the deployment's approved secret flow.
Never put the backend key in Vite configuration. This entrypoint expects
a loopback TLS reverse proxy, not the shared Replit preview or public artifact
router.

The ingress must terminate TLS, preserve the exact canonical `Host`, reject
every other hostname (including default platform aliases), and block direct
access to the loopback listener. Protect access using the approved ingress
policy; allow the synthetic Hub's outbound submission through that same
protected path. No inbound connection to the Hub is needed. Protect
`/healthz` in the same way; it reports process status, not readiness.

## Seed and operate the staging authority

Apply `artifacts/api-server/src/white-label-pilot/schema.sql` only to the
approved dedicated staging database. Insert one `wl_pilot_binding` row with
the generated deployment UUID, exact pilot workspace slug and synthetic
display name. Grant the separate web database role SELECT on binding/evidence
and INSERT on evidence/support audit; no table ownership, UPDATE or DELETE.
Use a separate custodian identity for backup/restore. Set
`WL_PILOT_DATABASE_URL` through the staging secret manager.

Provision `WL_PILOT_AUTHORITY_FILE` as an absolute path on storage outside the
database backup. A separate custodian owns the file and its parent directory;
the web process can read but cannot write or replace either. Use mode `0640`
or stricter, no untrusted group members, and same-directory atomic replacement.
Keep an independent versioned recovery history and never roll it back with the
database. The file contains the initial `host`, `workspace`, `deploymentId`,
`suspended`, `owner: {subject,email}`, `hub`, `support`, and `checkpoint`.
Start suspended, with `hub` and `support` null and checkpoint count zero and a
64-zero head. Check the provider's exact account and verified email out of band
before provisioning or replacement.

Enroll one synthetic Hub by independently checking its Ed25519 public key and
binding `hub: {id,keyId,publicKey,expiresAt,approvedDigests}`. Do not reuse keys.
For each approved projection the custodian reviews the exact values and permits
the SHA-256 of the UTF-8 compact JSON array
`["gp.white-label-pilot.evidence.v1", deploymentId, workspace, hubId, keyId, id, kind, outcome, observedAt]`
in `approvedDigests`. The Hub signs those same bytes, submits the strict
projection to `POST /api/white-label-pilot/evidence`, and encodes the signature
as unpadded base64url. The approved window is five minutes with at most 30
seconds of future skew; ids must be unique. Do not send logs, attachments,
private keys or unapproved identifiers. Original evidence stays with its
custodian. A signature here authenticates the approved projection, not the
reported outcome.

A `201` means retained, not yet displayed. Reconcile the pending records in
the protected store against the approved digests and independent submission
records. Run `tsx src/white-label-pilot/checkpoint.ts` from the API directory in
the staging runtime environment. It checks the prior checkpoint and prints a
candidate count/head, without changing either authority or database. Adopt it
only after review. The owner can see the pinned prefix; no uncheckpointed
records are shown. This pilot is limited to 500 retained projections.

## Witness and retain results

### Combined live run on the approved staging VM

Use the maintained [staging launcher](../../scripts/cloud/white-label-staging/rehearse-owner-window.sh)
with `--full`, with `rehearsal-db.sh`, `rehearsal-authority.mjs`, and
`rehearsal-full-flow.sh` next to it in the operator's Cloud Shell home
directory. Run `bash ~/rehearse-owner-window.sh --full` only after the
replacement owner and support user have accepted their synthetic invites and
verified their primary emails. The launcher verifies both identities in Clerk
before opening the browser window. Use separate browser profiles for each.

On the already allowlisted Mac, put `synthetic-hub-sender.mjs` in your working
directory and use Node 22 or later. At the launcher prompt, run
`node synthetic-hub-sender.mjs init ~/wl-pilot-sender` (a new directory) and
paste **only** the one-line public registration into Cloud Shell. Follow the
launcher prompts for `prepare`; replace `REHEARSAL_DIR` with
`~/wl-pilot-sender`. Submit with
`node synthetic-hub-sender.mjs send ~/wl-pilot-sender initial 201` and then
`node synthetic-hub-sender.mjs send ~/wl-pilot-sender initial 409` for the exact
replay. Use the expected status and phase specified by the current prompt
after that. `probe-retired` creates a fresh signed test submission, so a
retired-key denial is not confused with a stale timestamp. The key directory
stays on the Mac; do not upload it, print private keys, or paste signed bodies.

The full run uses a separate socket-only PostgreSQL instance. It does not
modify the installed staging database, original authority, IAP policy, DNS, or
firewall. The restore uses a fresh database with the current checkpoint and
revocation state held outside the dump. It never serves the stale copy.
This tests isolated restore on the staging host; it is not a backup-destination
or host-loss exercise. The support grant lasts two minutes. On success, a
root-only audit projection retains the ticket, timestamp and confirmation of
the subject match without copying the account identifier into operator output.
The timed rollback closes the route even if the operator disconnects.

Record the staging origin, exact source/build digest, review ticket, UTC times,
expected and actual outcomes, and assessor initials. Do not retain cookies,
tokens, raw logs, private keys or personal details in the rehearsal report.

1. **Sign-in and scope:** Sign in as the invited verified owner on the exact
   protected HTTPS origin and reopen the workspace in a fresh browser session.
   Test denied anonymous, another verified account, unverified primary email,
   wrong origin/host and shared admin/API paths. Inspect no-store headers and
   prove that denied calls return no customer data.
2. **Evidence:** Submit a synthetic approved projection with the assigned key;
   checkpoint it and confirm that the owner sees the exact source timestamp,
   id and digest. Test wrong, expired and superseded keys, a replay, a tampered
   digest, and attempts to include raw fields. Verify Hub credentials cannot
   read the workspace.
3. **Revoke and replace:** Atomically suspend the pilot and confirm the next
   request from the already signed-in owner and Hub is denied. Quiesce the
   ingress and listener before replacing keys or resuming; drain and review any
   in-flight requests. Verify the replacement owner out of band and pin their
   new subject and verified email. Reopen and retest the old browser session and
   old Hub key. Do not change shared membership rows or delegate ownership to
   support. Revocation cannot retract bytes previously displayed to an owner.
4. **Recover:** Quiesce the isolated staging clone. Require the latest
   separately retained authority, including checkpoint and revocations; never
   restore an earlier authority with its DB dump. Restore a database copy and
   verify its checkpoint. A backup that predates the checkpoint or has altered
   history must remain closed. Reconcile any uncheckpointed tail while closed,
   and replace the Hub key before resuming a restored copy. Repeat old-owner
   and old-Hub denial and compare retained approved evidence hashes.
5. **Support:** Issue a distinct verified support subject and ticket in
   `support: {identity:{subject,email},ticket,startsAt,expiresAt}` for no more
   than 15 minutes. Call only `GET /api/white-label-pilot/support`; record its
   durable access audit. Confirm denial of workspace evidence during the lease
   and denial of diagnostics after expiry. Remove the grant and retain the audit.

If a gate has not been witnessed, record **not witnessed** rather than passed.
This document does not authorize publishing, changes to production DNS or live
Hub configuration, or inviting a real customer.
