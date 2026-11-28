# White Label document product — non-CUI candidate

This is a separately built customer document room, **not** an upgrade already
installed on Google Cloud. It reuses the pilot's deployment-authority format,
host checks and dedicated packaging approach. Its database and private bucket
are separate from the existing metadata pilot. No source/data migration runs.

## Product boundary

One organization per dedicated deployment. Clerk verified subject plus verified
primary email identifies members; no local-token, email-only account adoption,
Clerk Organizations tenant, public signup-to-membership, or anonymous shares.
The initial owner is pinned in the authority file and seeded by an explicit
operator command. Owners cannot revoke themselves through the customer API.

An owner records reader/contributor invitations; recording alone sends no mail.
Separately requested minimal notices require the dedicated approved mail binding
described below. The room URL may also be communicated out of band. Invitations expire in seven
days, and first claim binds the verified Clerk subject. Revoked memberships do
not reactivate on sign-in; a new explicit invitation is required. Owners grant
each available file to active named members only.
New grants expire after seven days; explicitly granting an expired grant renews
it. Existing legacy grants without an expiry retain their original semantics.
Email does not extend either an invitation or a grant.

Readers download only granted files. Contributors additionally upload/manage
their own files. Owners manage every file, members, grants and branding.
Branding is a display name (80 characters) and one of three accessible accents.
Contributors/owners can associate a newly uploaded original with an accessible
available original as a return. Returns use the same upload limits, scanning,
exact-byte custody and management roles; no overwrite or reader upgrade occurs.
Owners can see all returns; sharing a return with another member still requires
an explicit grant. Received/shared filters describe repository records, not email
mailbox messages or confirmation that a human read a file.
No logo upload, full mailbox, email attachments, AI, compression, native agents, recruiting,
payments, provisioning or unrelated application runs in this package.

## Public entry and sign-in

The public site's build must explicitly configure the independently reviewed
`VITE_WL_DOCUMENTS_WORKSPACE_URL` as `https://<approved-dedicated-host>/documents.html`.
Only HTTPS with this exact path, no credentials, non-default port, query or
fragment is accepted. No destination is inferred from the VM/project name.
Without it, White Label shows a readiness blocker instead of the unusable
shared Composer link. This setting is a reviewed destination, not an identity
or authorization grant.

The dedicated entry permits cross-site **top-level document GET navigation**
from Products/email; cross-site API requests and iframe navigation remain
denied. The document sign-in explicitly returns to its own fixed room entry,
ignoring caller-supplied `next`/redirect destinations. Account changes get a new
query cache immediately; repository read errors remain visible rather than
returning visitors to a working-looking landing page. This candidate is still
Clerk-only. These changes do not authorize converting the existing VM-local
pilot to Clerk or adopting its accounts by email.

## Protected transactional notices — disabled by default

Only owners may request invitation/file notices to a named member. File notices
require a currently available document and a current explicit grant; invitation
notices require the existing unclaimed, unexpired owner invitation. Permission
is checked at request/claim and immediately before the bounded transport call.
An already authorized in-flight email cannot be recalled on later revocation,
but its fixed room URL confers no document authority. Downloads always recheck
current membership, expiry and grants.

The existing shared Resend pattern was evaluated but is **not imported**: its
sender and shared credentials are unrelated, and the installed SDK request
options do not expose a timeout signal. The dedicated adapter uses Resend's
fixed HTTPS endpoint with an eight-second abort and redirect rejection.
No Gmail fallback, file bytes, filenames, public object URL, grant/token,
credentials or user-supplied message is included in the notice.

Mail activation requires independent target approval, including permitted
egress for this service, and target-only configuration:

- `WL_DOCUMENTS_RESEND_API_KEY`: dedicated document-product credential, not
  `RESEND_API_KEY` or the owner's alert mailbox.
- `WL_DOCUMENTS_NOTIFICATION_BINDING_FILE`: absolute protected JSON file,
  mode 0640 or stricter, with this exact shape:

  ```
  {
    "deploymentId": "<exact authority deployment UUID>",
    "host": "<exact authority host>",
    "approved": true,
    "from": "<approved sender email>",
    "recipients": ["<approved synthetic-test recipient email>"],
    "egressOrigin": "https://api.resend.com"
  }
  ```

This is a schema example, not an approved binding. No sender/recipient has been
approved here. The initial mail pilot permits only the exact recipient
allowlist. Membership is still mandatory; the allowlist never supplies it.
Binding drift fails closed. File reads/ordinary uploads remain usable if mail
is disabled or fails. Application configuration does not itself establish
kernel/network egress enforcement or authorize changing installed isolation.

Notices are durably queued inside the dedicated serialized PostgreSQL metadata,
deduplicated by invitation or grant generation, and dispatched by the request.
No background mail worker is installed. A queued notice after interruption
requires an owner's visible retry. Each notice has at most three attempts,
one minute apart, within one hour, using the same provider idempotency key.
New notice limits are 20/hour per sender and 5/hour per recipient, with 1,000
lifetime records. No history is silently discarded. Provider idempotency is
relied on only inside that one-hour retry window.

UI states distinguish **queued**, **provider-accepted** and **failed**.
Delivery/read evidence is explicitly **not collected**; acceptance is not
delivery or reading. No unauthenticated webhook can set delivery status.
Stored provider IDs are omitted from member/browser responses.

For an existing *confirmed dedicated document database*, a separately admitted
operator upgrade may apply `share/upgrade-exchange.sql` while writes are
suspended, after backup. This adds only an outbox-preservation constraint; it
does not provision/migrate accounts, storage or unrelated application tables.
New installations include the same guard. It prevents old metadata parsers
from erasing notice history on rollback. Do not remove it to run an older
writer: use an independently admitted exchange-aware rollback release, or
leave the room closed. Retain signed release controls and backups separately.
No upgrade SQL is run automatically by the service or package build.

## File custody and limitations

- Non-CUI only; explicit confirmation before upload and sharing.
- 1–10,485,760 bytes, UTF-8 `.txt`/`.csv` and `.pdf` only. PDF magic is checked;
  this is not structural PDF sanitization. Unsupported binaries/macros/archives
  are rejected. File content is always untrusted.
- Browser hashes exact bytes and requests a 5-minute, size-bound, create-only
  GCS PUT capability. Bytes go directly to the dedicated private bucket.
- Finalization pins an immutable object generation, checks byte length/SHA-256,
  checks type, then requires `/usr/bin/clamscan` with daily definitions updated
  within 48 hours. Malware/integrity failures quarantine; scanner/storage
  outages leave pending, never falsely clean. Malware scanning is not a promise
  to detect all threats.
- Download is an authenticated API attachment, not a presigned GET. It verifies
  the stored generation and exact bytes, then rechecks membership/grants/state
  immediately before authorizing the response. Revocation blocks subsequent
  requests. Bytes already received or a response already authorized/in flight
  cannot be recalled.
- No previews, inline HTML/PDF execution, public object route, or object-path API.
  Attachment responses use octet-stream, sandbox CSP, nosniff and no-store.
- Deletion first removes access. Storage failures remain `deletion_pending`.
  While the upload capability could still be used, cleanup stays pending for
  six minutes after reservation; the operator retries the visible deletion.
  Retries remove all enumerated active/noncurrent GCS generations before
  marking deleted. Provider soft-delete/retention and backup copies can remain
  until their separately configured retention expires; **deleted is not a
  physical-erasure certificate**. Pending deletion never grants download.
- Pending uploads are resumable only if object transfer finished; otherwise
  cancel and reupload. No background cleanup job is bundled.
- Pilot bounds: 100 lifetime membership records, 500 lifetime file records,
  10 GiB active reserved bytes, 2,000 activity entries. Historical entries are
  not silently dropped; capacity fails explicitly and needs reviewed expansion.
  The UI shows the newest 200 owner entries or 100 personal entries; the backup
  preserves all. Downloads record authorization, not confirmed client receipt.

## Build and dependencies

From the repository root:

```
bash scripts/cloud/white-label-staging/build-document-package.sh
```

Outputs a content-named archive under ignored `generated-artifacts/`. It includes
only the document frontend, bundled Node server, bundled preparation/maintenance
tools, schema, operations/readiness notes and input/asset checksums. The web
entry does not import maintenance tools. Node **22 or newer**, PostgreSQL **15
or newer**, ClamAV and refreshed definitions, a TLS ingress, ADC GCS identity
and the reviewed private bucket are external prerequisites, not silently
provisioned. No npm install or unrelated frontend/source is needed on target.
Archive checksums/input manifests are **not signatures**.

## Required configuration

Configure through the target's protected environment/secrets mechanism, never
put values or credentials into this repository or the release:

- `PORT`: a separately reviewed loopback-only port, not the working pilot port.
- `WL_PILOT_AUTHORITY_FILE`: absolute mode-0640-or-stricter authority JSON using
  the existing pilot schema (host/workspace/deploymentId/owner/suspension and
  required governance fields). This document candidate does not remove the
  Hub/SpiderClaw baseline or implement its missing runtime integration.
- `WL_DOCUMENTS_PUBLIC_DIR`: candidate's absolute `public` directory.
- `WL_DOCUMENTS_DATABASE_URL`: **new dedicated document database**, never the
  existing application DB. Runtime gets only CONNECT, schema USAGE and
  SELECT/UPDATE on `wl_document_workspace`. No runtime DDL, CREATE, INSERT,
  DELETE, superuser, role admin or migration authority.
- `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`: matching environment; keep the
  existing identity provider. Production identity must be resolved/approved in
  that production tenant, never copied from a development user.
- `WL_DOCUMENTS_GOOGLE_PROJECT`, `WL_DOCUMENTS_GOOGLE_PROJECT_NUMBER`,
  `WL_DOCUMENTS_BUCKET`, `WL_DOCUMENTS_LOCATION`: explicitly approved project
  and private bucket boundary. Startup checks bucket project number, location,
  uniform access and enforced public-access prevention. No Replit storage,
  local-disk, or platform identity fallback exists.

GCS runtime needs bucket metadata read, object read/create/delete/list and
approved URL-signing capability. Determine exact existing least-privilege IAM
and CORS in the target review; **this work does not grant IAM or enable APIs**.
CORS must allow only the exact HTTPS room origin, PUT, content-type and
x-goog-if-generation-match; browser supplies the signed content-length.
Configure bounded ingress request/time limits and GCS quotas. Test browser PUT
and size/create-only constraints against real GCS before promotion.

For explicit **new-database** preparation, suspend authority, use the schema
owner's temporary configuration, set `WL_DOCUMENTS_NAME` and run:

```
node share/prepare.mjs
```

It refuses an occupied schema and seeds the exact authority owner. Then grant
only the runtime privileges, switch to the runtime identity, and review the
authority before unsuspending. The service never creates an owner at startup.

## Backup / restore

Stop the document service and suspend its authority before maintenance.
Use a private encrypted backup volume with approved location/access/retention.
The tool creates a new mode-0700 directory, stores metadata separately from
original bytes, verifies available files, and writes `COMPLETE.sha256` last.
Absence of that marker means **incomplete backup**. Metadata and checksum are
administrative custody, not a signature or tamper-proof external anchor.

```
node share/maintenance.mjs backup /absolute/private/new-snapshot
```

For restore, use a separate empty database and separately approved empty private
bucket, with the **same deployment/workspace/owner identity** under suspended
authority. Never point restore at the working database/bucket:

```
node share/maintenance.mjs restore-new-database /absolute/private/new-snapshot
```

Restore refuses an occupied document schema before object writes, verifies
available byte hashes, uploads with create-only generation preconditions, binds
new generation numbers, and commits metadata only when all required files
succeed. Failure can leave inaccessible orphan objects in the new restore
bucket; preserve the diagnostic and review cleanup rather than overwriting.
In-progress uploads and deletions remain pending, not fabricated completed
files. Quarantined files remain quarantined. Test restored member grants,
revocation and exact bytes before switching any traffic. Encryption at rest,
offsite backups, retention and real GCS restoration remain target acceptance.

## Private Google handoff and rollback — no implicit execution authority

Intended target from earlier operator context: project
`white-label-platform-515500`, VM `gp-wl-staging-vm`, zone `us-central1-a`.
The older whole-platform `creatorvault-467515` project is **not** this target.
These are intended identifiers, not fresh inventory evidence.

1. An authorized operator first confirms active Google identity, project,
   exact VM identity/zone, existing systemd/ingress ports, release path, database,
   accounts and backup state using read-only inspection. This environment had
   no active gcloud account; no live inventory or deployment was performed.
2. Verify source/input hashes, minimal inventory, tests and clean-room runtime.
   Obtain an externally governed candidate signature and independently verify
   it. The archive produced here is unsigned and must not be promoted as signed.
3. Resolve the readiness gaps and obtain exact-target authority before creating
   any bucket/database/account, granting IAM, installing packages or changing
   ingress. Do not reuse shared identities/DBs merely to make startup pass.
4. Stage the candidate alongside, not over, the working pilot. Use a separate
   loopback listener/service; keep existing service, accounts and data intact.
   Adapt the provided service template only after dependency/path review.
5. Privately qualify real Clerk login/MFA, invite claim, GCS PUT/CORS, scan,
   member download/revoke, interrupted transfer, deletion, restart and restored
   bytes on the intended target. Record failures and evidence; source/browser
   fixtures cannot qualify the target.
6. Promotion/public launch require separate approval. For rollback, stop only
   the candidate listener, restore its dedicated ingress mapping, retain its
   data for recovery, and return to the untouched prior release. Do not apply
   a document schema to the prior release or restore over customer records.
