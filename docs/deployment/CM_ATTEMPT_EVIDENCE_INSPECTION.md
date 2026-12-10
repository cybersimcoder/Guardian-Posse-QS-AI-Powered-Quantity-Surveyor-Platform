# CM attempt evidence: capture failures and key-free offline inspection

## Source and authority

The portable inspector and its source tests were reconciled from canonical
Guardian Posse QS PR 109, master
`c4133194dfec1d3bc4731a140e725a1c2f37a6db`.
The separate `cm-attempt/v1` stream records admission and proposed terminal
observations; it is not the primary CM business-receipt format.

This guide does not authorize database access, customer export, key provisioning,
storage activation, replay, installation or release signing. Use the exact
reviewed source. Never export server HMAC keys, key rings or credentials.

## Independent capture-failure warning custody

Admission capture failure blocks only the affected CM mutation with a 503 and
`businessDispatched:false`. Terminal capture failure preserves the primary
business response and explicitly reports `terminal_unconfirmed`; it must not
automatically retry or rewrite a committed operation.

Both failures now produce a sanitized stderr warning with the server-generated
attempt UUID. If the existing private warning spool has been independently
provisioned, qualified and explicitly configured, the same failures also enter
that database-independent custody lane as `cm-attempt-admission` or
`cm-attempt-terminal`. The warning record's `requestId` field holds the CM attempt
UUID for these two kinds. No actor identity, body, database error or customer
payload is retained. Existing capacity, private-path, ownership, bounded-queue,
no-rotation and no-uncertain-retry rules remain in force.

No spool is created or enabled automatically. Warning storage can fail; its
failure is explicit and never makes the mutation successful or destroys earlier
records. A retained warning is an unsigned observation, not a missing receipt,
proof of business effect, authenticated custody or evidence of complete capture.
The API collector's current-process delivery counters do not count this separate
CM attempt lane. Read the actual CM capture headers, receipts and scoped warning
observations rather than inferring their health from generic API counters.

CM Vault keeps a confirmed business result separate from its attempt-capture
acknowledgement. All mutation success notices show an evidence-review warning
when that acknowledgement is missing, inconsistent or unconfirmed, including
successful reconciliation. A recorded acknowledgement needs matching attempt
and receipt identifiers in the response headers and body. These are server
acknowledgements, not independent receipt verification. A confirmed business
operation still retires its local retry key; a capture gap must not encourage a
second business action. If key cleanup also fails, the notice reports both gaps.

See `lib/db/scripts/create-api-operation-journal.md` for the separate API journal
approval boundary. A journal and a warning spool have different purposes.

## Approved read-only projection

An independently authorized operator may capture an approved attempt scope from
a read-only consistent snapshot. Use restrictive file permissions and approved
handling; unverified/unscoped project references are not owner-download authority.
Retain both start and terminal rows when present. Do not discard an unmatched
start, change timestamps, renumber IDs, fabricate terminals or repair outcomes.

Example SQL is a template only, not permission to connect:

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '2s';
SET LOCAL lock_timeout = '1s';
SELECT jsonb_build_object('schema', 'gp.cm-attempt-export.v1',
  'rows', COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]'::jsonb))
FROM (
  SELECT id, event_type AS "eventType", method,
         status_code AS "statusCode", metadata
  FROM qs_audit_logs
  WHERE metadata->'chain'->>'stream' = 'cm-attempts'
    AND metadata->'cmAttempt'->>'attemptId' = '<known-attempt-uuid>'
  ORDER BY id LIMIT 10001
) r;
ROLLBACK;
```

Save the scalar UTF-8 JSON result, not console table headings:

```json
{"schema":"gp.cm-attempt-export.v1","rows":[]}
```

Capture is limited to 10,001 rows so overflow can be detected. If the safety cap
or timeout is reached, stop and revise the authorized scope; never claim complete
capture. IDs may have gaps because other streams share the audit table.

## Exact-byte custody and invocation

Have the approved custody process retain SHA-256 of the exact file bytes
separately before transfer. A fresh checksum computed from an untrusted file
does not establish provenance or completeness.

```sh
node scripts/offline/verify-cm-attempts.mjs "$APPROVED_ATTEMPT_FILE" \
  --expected-sha256 "$RETAINED_FILE_SHA256"
```

The inputs above are operator-supplied file/checksum references, not credentials.
The inspector performs no network/database access, signing, replay or input
write. It accepts at most 16 MiB and 10,000 rows and refuses final-component
symlinks and non-regular files. It checks maintained action/method pairs,
timestamps, ordering, unique receipt IDs/stages, scope/status semantics and
matching paired actor/input/action/project-reference/request-time bindings.
The reconciled inspector additionally refuses a rollback carrying a successful
HTTP status and a primary-action link without verified project scope. These
checks do not turn structural inspection into authenticated verification.
Admission rows accept both the reconciled writer's null status and the legacy
canonical database default of 200. The start envelope still has null
`httpStatus`; neither database representation proves HTTP completion or success.
Historical rows are not rewritten to make the new inspector accept them.

| Exit | Verdict | Meaning |
| --- | --- | --- |
| 0 | `STRUCTURALLY_CONSISTENT_UNAUTHENTICATED` | Supplied paired projections are structurally consistent; not business success. |
| 2 | `INCOMPLETE_OR_UNKNOWN` | Empty input, missing start/terminal, or an unconfirmed business outcome. |
| 1 | `INVALID_OR_UNAVAILABLE` | Invalid arguments, unavailable/oversized/malformed input, checksum mismatch or inconsistent structure. |

Reports omit raw metadata and keep `authenticated`, `chainVerified`,
`primaryBusinessReceiptsVerified`, `streamCompletenessVerified` and
`releaseReady` false. A forged integrity label cannot change this.
Complete-pair/tail removal, rewritten projections/checksums and a malicious
source cannot be detected without independent custody and anchors.

Never use exit 0 to authorize a retry/compensation, close a gap, approve disposal
or sign a release. Private hash preimages, HMAC/PQC envelopes, business receipts,
transport delivery and action effects are not verified by this inspector.

## Qualification

Portable checks:

```sh
node --test scripts/offline/test-cm-attempts.mjs scripts/offline/test-aur-integrity.mjs
```

The guarded disposable PostgreSQL CM suite also sends actual HTTP-produced
committed/rolled-back/denied projections to a fresh, empty-environment inspector
process. These synthetic/local software checks are not production custody,
independent live-account assessment or native/signed-release acceptance.
