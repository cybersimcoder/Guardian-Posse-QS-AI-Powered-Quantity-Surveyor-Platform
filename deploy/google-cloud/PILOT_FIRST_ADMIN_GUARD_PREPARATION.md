# Cloud first-admin guard: source preparation

**Prepared in source only. No installed signed bytes, cloud resources,
credentials, database objects or activation controls were changed.**

## What the next cloud build will do

The dedicated cloud release builder now invokes the API build with
`--cloud-pilot`. That build substitutes a fixed first-admin denial constant
into the server code. Its `/platform/setup` route returns HTTP **403**
with `cloud_first_admin_enrollment_closed` and `Cache-Control: no-store`
**before any setup database query, password derivation or account insert**.

The denial is the same for local, hosted and unspecified `GP_AUTH_MODE`.
Request bodies, headers, loopback origin, an installation bearer token, and
runtime environment/global variables cannot reopen the compiled cloud guard.
An empty, populated, disabled-user or subsequently emptied table does not
change this denial. The public Clerk bypass alone is therefore insufficient
to reach the setup handler in the *new cloud build*.

The build emits `dist/cloud-first-admin-policy.json`; both the dedicated
cloud builder and candidate assembler reject a missing, unsafe or reopened
policy. The file describes the build and is included in the API payload.
It is **not** read by the runtime guard and is not independent evidence
that arbitrary code is safe. Signing and exact-byte behavioral qualification
remain separate.

## What deliberately stays unchanged

- Ordinary source/dev and ordinary API/Hub builds retain their current local
  setup behavior. This cloud-specific change is not a blanket migration or
  account-policy change for working offline Hub installations.
- The existing setup page already displays the response's `message` when
  setup is denied and does not save a session token or navigate on failure.
  No frontend or browser identity configuration was changed.
- The retained manifest
  `2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`
  continues to identify the *older* signed candidate with the previously
  observed setup behavior. The source change does not retroactively modify
  or qualify that candidate.
- The Google pilot API remains stopped, disabled and activation-blocked.
  No complete cloud build, new candidate, signature, upload or VM application
  run was performed for this preparation.

## Verification and limits

The isolated HTTP lifecycle tests use an in-memory synthetic store rather
than a real database. They exercise denial before any database read or lock,
across local/hosted/unspecified modes, with an installation bearer token and
spoofed approval fields, including an emptied user table. Existing synthetic
Hub setup, concurrency, login and password-change cases remain covered.

Additional tests compile the actual dependency-free guard with the same
esbuild substitution used by the build: a compiled cloud guard stays closed
even when a runtime marker attempts to disable it, while an ordinary compiled
guard retains Hub behavior. A build-wiring regression checks that the existing
esbuild `define` object cannot shadow the guard substitution. Candidate
assembly fixtures reject missing and reopened policy metadata.

Run:

```bash
pnpm --filter @workspace/api-server exec vitest run \
  src/middleware/cloudFirstAdminGuard.test.ts \
  src/routes/platform-auth.lifecycle.test.ts
node --test scripts/cloud/test-cloud-release.mjs
pnpm --filter @workspace/api-server run typecheck
```

This is **deny-only preparation**, not a working enrollment mechanism.
It does not establish an approved administrator, first-admin authority,
session revocation, route coverage, schema readiness, scheduler inhibition
or application readiness. Neither local nor hosted identity was selected.

The subsequent [owner-authorized enrollment design](PILOT_OWNER_AUTHORIZED_ENROLLMENT_DESIGN.md)
specifies a separate one-shot installation path and recovery requirements.
It is a proposal only and does not add an exception to the compiled HTTP guard.

## Before promotion

Review this source change; build a new complete candidate, independently
verify the closed compiled handler and payload policy, obtain a new publisher
signature, and qualify the exact delivered bytes. Do not patch the signed
installation in place. Keep activation blocked while preparing a separately
approved owner-bound first-admin enrollment mechanism and closing the
database/startup-effect gates. The guard intentionally has no token-based
or environment-variable bypass that could stand in for that future ceremony.
