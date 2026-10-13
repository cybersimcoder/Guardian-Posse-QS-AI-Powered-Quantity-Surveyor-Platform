# Talent Scout dedicated recruiting mailbox

Candidate outreach and automated reply polling use only these secrets:

- `TALENT_SCOUT_GMAIL_EMAIL`: the already approved candidate sender/receiver.
- `TALENT_SCOUT_GMAIL_APP_PASSWORD`: a Gmail App Password belonging to that account.

The address must match the approved identity in `candidateMailbox.ts`.
Use the secure Replit Secrets flow; never put either value in source, test
fixtures, screenshots, logs, or chat. Do not replace `GMAIL_EMAIL` or
`GMAIL_APP_PASSWORD`: those continue serving other workflows.

The installed Gmail OAuth connector is separate from this native SMTP/IMAP
transport. Connecting another account does not authenticate this mailbox.
The Workspace administrator must permit this account's IMAP and App Password
access. Never bypass that policy or substitute a different sender.

## Verify before publishing

Once the dedicated secrets are saved, run:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/verify-candidate-mailbox.ts
```

This authenticates SMTP and opens IMAP INBOX read-only. It sends no messages,
downloads no messages, changes no inbox flags and performs no database access.
A successful result establishes authentication only, not delivery or candidate
reply correlation. An approved end-to-end test remains separate.

Restart the API workflow after setting credentials. Until valid dedicated
credentials exist, candidate sends fail closed and the reply scheduler does
not start. Credential presence alone is never reported as verified delivery.

## Reply history

New inbound deduplication keys bind the approved mailbox identity, server
UIDVALIDITY and numeric UID. Legacy numeric keys and historical rows remain
unchanged, and are not adopted as this mailbox's watermark. A UIDVALIDITY
change resets scanning to that epoch's persisted position.

This is UID-based deduplication, not RFC Message-ID-based deduplication across
server UIDVALIDITY changes. Do not claim it proves unique ingestion across an
IMAP epoch reset. No schema conversion or historical-record rewrite occurs.

## Live retirement acceptance

The reviewed production demo/job cleanup runs on published application startup.
After publishing, use read-only production queries and public endpoints to
confirm the reviewed demos are archived, reviewed partner postings are closed,
operator-created scouts remain active, and historical records remain intact.
Revision-mismatched rows stay preserved for review rather than forced closed.

## Readiness tracking

Administrators can open Talent Scout **Operations → Readiness**
(`/app/readiness`). The view refreshes every 30 seconds and separates preview,
published, and native scope. It reads approved retirement counts without
changing scouts, jobs, or history. Missing reviewed rows are a blocker, not a
successful retirement.

**Run mailbox check** authenticates SMTP and admits a read-only IMAP INBOX.
It sends no email, downloads no messages and changes no inbox flags. Unlike
the database-free CLI preflight, this action retains a masked operational
observation in the audit store. Observations are scoped to the runtime and
bound to dedicated credentials using a keyed internal digest; that binding
and credential values never appear in the API response. Key/credential
rotation invalidates earlier observations; successful checks expire after
24 hours. Configuration, authentication, persistence and refresh failures do
not become passing results.

These are ordinary operational observations, not signed governance receipts.
“Tracked observations current” is not overall production acceptance. Delivery,
end-to-end reply correlation, AI acceptance and historical custody remain
separate checks. This view does not publish or dispatch outreach.
