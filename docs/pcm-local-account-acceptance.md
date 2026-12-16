# Scoped local-account acceptance — default off, not production qualified

This change selects a local password-account compatibility adapter only in the
explicit browser-acceptance composition. Normal `security.ts`, platform token
issuance, main application startup and NC2 codecs/allowlists are unchanged.
No deployment, database, frontend, service, proof or device activation is needed
for the restricted fixtures.

## Authority and request order

1. Existing explicit opt-ins, development-only configuration, owned disposable
   database custody, exact origin and private job-directory gates still apply.
2. Ingress/origin and raw method/path allowlisting precede authentication.
3. Protected operations require exact HS256 platform password-session claims:
   sub/email/name/role/source/iat/exp, valid UUID subject, no extra claims,
   no future iat, valid expiry and at most seven-day lifetime.
4. A fresh ID-based account read selects only id/email/name/role/active. It is
   bounded to three seconds, never selects a password hash, never caches positive
   authority, and fails closed on unavailable/missing/inactive/stale accounts.
   Only matching current admin/superAdmin accounts pass. A timeout bounds the
   authorization wait; it does not assert PostgreSQL query cancellation.
5. The principal is held in a private WeakMap. Untrusted request properties
   cannot construct it. Compatibility email/admin fields are cleared on entry
   and rejection, and are set only after current-account authorization.
6. Only after authentication, protected request text is parsed with 16,384-byte
   and depth-24 limits. Duplicate decoded property names, malformed JSON,
   unknown fields, coercions and client-owned authority fields/headers fail.
   Platform setup/login retains its existing parser and policy.

Forbidden authority headers are explicitly x-user-email, x-admin, x-is-admin,
x-principal and x-verified-email. No unrelated header names are guessed.
No legacy, Clerk, OTP, action, device, Mac-owner or local-operator token becomes
an accepted password session. No global verifier is relaxed.

## Canonical approval and historical purpose separation

PCM intake records a separately versioned localRequester account-ID context.
The acceptance governance router verifies the pending exact job against the
broker snapshot, then creates `gp.pcm.local-approval-stamp.v1` in the existing
canonical audit context. It binds the stable approver ID, current identity/role,
scope, job ID/digest, policy and approval reference. No new table or migration
is introduced. This is canonical keyed-chain authentication, not an independent
signature, human-presence proof or dual-control guarantee.

The live reader requires the keyed, valid, nontruncated canonical chain and
stamp binding, then rechecks original approver eligibility by stable ID. Both
authorization and pre-SPENT consumption use this live reader. Same-email
replacement accounts cannot inherit authority. Unstamped legacy approvals are
not upgraded; a fresh supported approval is required.

Historical verification uses a separate reader: the original stamp and canonical
chain must still authenticate, but current eligibility of the former approver
is not used to invalidate completed evidence. The current reviewer must still
authenticate afresh. Publication does not call run or create a new grant.

The underlying audit envelope remains governance-action/v1; the local stamp
and requester metadata are separately versioned within its authenticated context.

## Schema and fixture versions

- Public rejection schema: urn:guardianposse:pcm:local-account-rejection:1.0.0.
- Diagnostic schema: urn:guardianposse:pcm:local-account-diagnostic:2.0.0.
- Fixture manifest: lac-fixtures-2.0.0.
- Machine-readable schema values: src/services/localAcceptanceSchemas.ts.
- Machine-readable source manifest: src/services/localAcceptanceFixtures.ts.

JSON Schema is exported from strict Zod shapes using Draft 2020-12. Closed
tuples generate prefixItems and items:false at the same level, fixing the
chat-draft defect where the parent items:false rejected every tuple.
The account and original-approver dependency-error alternatives are separate
branches in v2 (19 branches). Historical v1 draft IDs/results are not relabeled.

Ajv 8 and ajv-formats validate these offline schema values in tests; no schema
resolution network or custom remote loader exists. Duplicate-key detection is
before JSON.parse. Cross-record status/code/request-ID matching, transport
headers, operation ownership, publication uncertainty and effect assertions
remain separate from structural validity.

Diagnostic schemas and consistency helpers are not a runtime diagnostic logger.
No raw requests, credentials, account rows, headers or stack traces are accepted
as diagnostic payload fields. Null effect counts mean unknown, never zero.
Synthetic records cannot attest their own truthful measurement.

## Restricted checks

Run only with approval for isolated tests:

```sh
pnpm --filter @workspace/api-server exec vitest run --configLoader runner \
  src/browserAcceptance.test.ts \
  src/services/localAccountAuthority.test.ts \
  src/services/localAcceptanceSchemas.test.ts \
  src/routes/local-account-acceptance.test.ts --maxWorkers=1
```

These use actual adapter/router functions, synthetic JWTs, in-memory account
and canonical/broker doubles. They do not instantiate SQLite or connect to
PostgreSQL. Network/listener/process entry points are denied in authority/router
tests and launcher cold-import tests. Codec, proof, native and device entry are
not exercised. Coverage is a named implemented subset, not an exhaustive pass
of all previously drafted LAC variants.

## Remaining gates and honest limitations

- PostgreSQL account reads and SQLite consumption are not one atomic transaction.
  Concurrent revocation serialization remains BLOCKED.
- No session epoch/revocation watermark exists. Copied JWT invalidation after
  sign-out/password change or role-change-and-restore remains BLOCKED.
- Unknown approval-write and admission-commit recovery need separate contracts.
  Existing approval/store errors do not establish rollback or safe retry.
  Do not infer zero effects from a generic 503.
- Publication after an attempted append reports uncertainty rather than an
  integrity verdict when confirmation is lost; reconcile the same deterministic
  operation identity rather than rerunning the job.
- Schemas are not globally substituted for every existing governance response.
  Existing success responses are retained; remaining generic approval/storage
  failure responses are not claimed fully qualified against the proposed mappings.
- Real browser login, canonical database compatibility, activated launcher
  listen/shutdown, historical publication with real stores, native direct-executor
  denial, Isabelle evaluation and generated-codebook CRTA remain NOT RUN/BLOCKED.
- Earlier whole-API typecheck failures describe a historical baseline. Current
  reconciliation checks are recorded in `pcm-roundtrip-sandbox.md`; focused
  checks alone must never be described as a clean whole-repository build.

Before interactive acceptance, separately approve the owned disposable database,
restricted API and frontend. Keep unrelated startup tasks off. Operator enters
credentials in the UI, never chat or recordings. Do not deploy, merge, enable
auto-merge, mark productionReady or activate services as part of this change.
